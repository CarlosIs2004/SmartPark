import { calcularCobro } from '../src/estancias/cobro';
import { OcupacionService } from '../src/estancias/ocupacion.service';
import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';

describe('Cobro y salida', () => {
  let t: AppDePruebas;
  let bloqueB: string;

  beforeAll(async () => {
    t = await AppDePruebas.crear();
    [{ id_zona: bloqueB }] = await t.db.query(
      `SELECT id_zona FROM zona WHERE nombre = 'Bloque B'`,
    );
  }, 30000);
  beforeEach(() => t.limpiar());
  afterAll(() => t?.cerrar());

  const reservar = async (c: { id: string; token: string }) => {
    const { body } = await t
      .conductor('post', '/conductor/destino', c.token, { id_zona: bloqueB })
      .expect(200);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', {
        id_estancia: c.id,
      })
      .expect(200);
    return body.puesto.codigo as string;
  };
  /** Vehicle parked since the given seconds, with its spot confirmed. */
  const estacionado = async (placa = 'DEM-1234', segundos = 600) => {
    const c = await t.ingresarConQr(placa);
    const puesto = await reservar(c);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/ocupacion`, {
        codigo_puesto: puesto,
      })
      .expect(200);
    await ingreso(c.id, segundos);
    return { ...c, puesto };
  };
  const ingreso = (id: string, segundos: number) =>
    t.db.query(
      `UPDATE estancia SET fecha_hora_ingreso = now() - make_interval(secs => $2) WHERE id_estancia = $1`,
      [id, segundos],
    );
  const liquidar = (id: string) =>
    t.encargado('post', `/encargado/estancias/${id}/liquidacion`);
  const pagar = (id: string, monto: number, extra: object = {}) =>
    t.encargado('post', `/encargado/estancias/${id}/pagos`, {
      monto,
      metodo: 'EFECTIVO',
      ...extra,
    });
  const cobrar = async (id: string) => {
    const { body } = await liquidar(id).expect(200);
    await pagar(id, body.pendiente).expect(200);
  };
  const salir = (placa: string) =>
    t.encargado('post', '/simulacion/lectura-salida', { placa });
  const salirManual = (id: string, cuerpo: object) =>
    t.encargado('post', `/encargado/estancias/${id}/salida`, cuerpo);
  const agotarGracia = (id: string) =>
    t.db.query(
      `UPDATE estancia SET fecha_limite_salida = now() - interval '1 second' WHERE id_estancia = $1`,
      [id],
    );
  const fila = async (id: string) =>
    (
      await t.db.query('SELECT * FROM estancia WHERE id_estancia = $1', [id])
    )[0];
  const estadoPuesto = async (codigo: string) =>
    (
      await t.db.query('SELECT estado FROM puesto WHERE codigo = $1', [codigo])
    )[0].estado;
  const auditoria = (accion: string) =>
    t.db.query('SELECT * FROM registro_auditoria WHERE accion = $1', [accion]);

  it.each([
    ['08:00:00', '09:10:00', 2, 2],
    ['08:00:00', '09:00:00', 1, 1],
    ['08:00:00', '09:00:01', 2, 2],
    ['08:00:00', '08:00:00', 1, 1],
  ])(
    'S01 la fórmula cobra de %s a %s: %s fracciones, USD %s (RF-09)',
    (desde, hasta, fracciones, total) => {
      const hora = (h: string) => new Date(`2026-12-14T${h}Z`);
      expect(
        calcularCobro(hora(desde), hora(hasta), {
          minutos_fraccion: 60,
          valor_fraccion: 1,
        }),
      ).toMatchObject({ fracciones, total });
    },
  );

  it('S02 la liquidación usa la tarifa vigente y congela la hora de cobro (RF-09)', async () => {
    const c = await estacionado('DEM-1234', 70 * 60);
    const { body } = await liquidar(c.id).expect(200);
    expect(body).toMatchObject({
      minutos: 70,
      fracciones: 2,
      valor_fraccion: 1,
      total: 2,
      pagado: 0,
      pendiente: 2,
    });
    expect((await fila(c.id)).fecha_hora_corte.toISOString()).toBe(
      body.fecha_hora_corte,
    );
  });

  it('S03 el pago registra método, referencia y encargado, y deja 15 minutos para salir (RF-10)', async () => {
    const c = await estacionado('DEM-1234', 70 * 60);
    const { body: cobro } = await liquidar(c.id).expect(200);

    const { body } = await pagar(c.id, 2, {
      metodo: 'TRANSFERENCIA',
      referencia: 'TR-99',
    }).expect(200);

    expect(body).toMatchObject({ estado: 'PAGADA' });
    const limite = new Date(cobro.fecha_hora_corte).getTime() + 15 * 60_000;
    expect(new Date(body.fecha_limite_salida).getTime()).toBe(limite);
    const pagos = await t.db.query('SELECT * FROM pago');
    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({
      id_estancia: c.id,
      monto: '2.00',
      metodo: 'TRANSFERENCIA',
      referencia: 'TR-99',
      minutos_cobrados: 70,
    });
    const [registro] = await auditoria('PAGO_CONFIRMADO');
    expect(registro).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      id_afectado: c.id,
    });
    const propia = await t
      .conductor('get', '/conductor/estancia', c.token)
      .expect(200);
    expect(propia.body.estado).toBe('PAGADA');
  });

  it.each([1, 1.99, 2.01, 3])(
    'S04 rechaza un monto de %s cuando debe 2 (RN-07, CP-03)',
    async (monto) => {
      const c = await estacionado('DEM-1234', 70 * 60);
      await liquidar(c.id).expect(200);

      const { body } = await pagar(c.id, monto).expect(409);

      expect(body.codigo).toBe('MONTO_NO_COINCIDE');
      expect((await fila(c.id)).estado).toBe('ACTIVA');
      expect(await t.db.query('SELECT * FROM pago')).toHaveLength(0);
      expect((await salir('DEM-1234').expect(409)).body.codigo).toBe(
        'PAGO_PENDIENTE',
      );
    },
  );

  it('S05 no se paga sin liquidar, con una liquidación vieja ni dos veces', async () => {
    const c = await estacionado();
    expect((await pagar(c.id, 1).expect(409)).body.codigo).toBe(
      'SIN_LIQUIDACION',
    );
    await liquidar(c.id).expect(200);
    await t.db.query(
      `UPDATE estancia SET fecha_hora_corte = now() - interval '16 minutes' WHERE id_estancia = $1`,
      [c.id],
    );
    expect((await pagar(c.id, 1).expect(409)).body.codigo).toBe(
      'SIN_LIQUIDACION',
    );
    await cobrar(c.id);
    expect((await pagar(c.id, 1).expect(409)).body.codigo).toBe(
      'SIN_LIQUIDACION',
    );
    expect((await liquidar(c.id).expect(409)).body.codigo).toBe('YA_PAGADA');
  });

  it('S06 dos confirmaciones simultáneas registran un solo pago', async () => {
    const c = await estacionado();
    await liquidar(c.id).expect(200);
    await t.abrirConexiones();

    const r = await Promise.all(
      Array.from({ length: 6 }, () => pagar(c.id, 1)),
    );

    expect(r.map((x) => x.status).sort((x, y) => x - y)).toEqual([
      200, 409, 409, 409, 409, 409,
    ]);
    expect(await t.db.query('SELECT * FROM pago')).toHaveLength(1);
  });

  it('S07 pagada y a tiempo: sale, se cierra, libera el puesto y revoca el QR (RF-11, RF-12, CP-05)', async () => {
    const c = await estacionado();
    await cobrar(c.id);

    const { body } = await salir('dem1234').expect(200);

    expect(body).toMatchObject({ estado: 'CERRADA', puesto: null });
    const estancia = await fila(c.id);
    expect(
      Math.abs(Date.now() - estancia.fecha_hora_salida.getTime()),
    ).toBeLessThan(5000);
    expect(await estadoPuesto(c.puesto)).toBe('DISPONIBLE');
    const propia = await t
      .conductor('get', '/conductor/estancia', c.token)
      .expect(401);
    expect(propia.body.codigo).toBe('SALIDA_REGISTRADA');
    expect(await auditoria('SALIDA_AUTORIZADA')).toHaveLength(1);
    expect((await salir('DEM-1234').expect(409)).body.codigo).toBe(
      'PLACA_NO_IDENTIFICADA',
    );
    expect((await estacionado('DEM-1234')).puesto).toBe(c.puesto);
  });

  it('S08 sin pago no sale y el rechazo queda auditado (RN-07, CP-03)', async () => {
    const c = await estacionado();
    expect((await salir('DEM-1234').expect(409)).body.codigo).toBe(
      'PAGO_PENDIENTE',
    );
    expect(await fila(c.id)).toMatchObject({
      estado: 'ACTIVA',
      fecha_hora_salida: null,
    });
    expect(await estadoPuesto(c.puesto)).toBe('OCUPADO');
    expect(await auditoria('SALIDA_RECHAZADA')).toHaveLength(1);
  });

  it('S09 pasados los 15 minutos recalcula desde el ingreso y cobra la diferencia (RN-08, CP-03)', async () => {
    const c = await estacionado('DEM-1234', 50 * 60);
    await cobrar(c.id);
    await agotarGracia(c.id);
    expect((await salir('DEM-1234').expect(409)).body.codigo).toBe(
      'GRACIA_VENCIDA',
    );
    await ingreso(c.id, 130 * 60);

    const { body } = await liquidar(c.id).expect(200);

    expect(body).toMatchObject({
      fracciones: 3,
      total: 3,
      pagado: 1,
      pendiente: 2,
    });
    expect((await pagar(c.id, 3).expect(409)).body.codigo).toBe(
      'MONTO_NO_COINCIDE',
    );
    await pagar(c.id, 2).expect(200);
    await salir('DEM-1234').expect(200);
  });

  it('S10 si la diferencia es cero, igual hace falta confirmarla para salir', async () => {
    const c = await estacionado();
    await cobrar(c.id);
    await agotarGracia(c.id);
    expect((await liquidar(c.id).expect(200)).body.pendiente).toBe(0);
    await salir('DEM-1234').expect(409);
    await pagar(c.id, 0).expect(200);
    await salir('DEM-1234').expect(200);
  });

  it('S11 la salida de una estancia sin confirmar no libera el puesto que ya usa otra', async () => {
    const a = await t.ingresarConQr('DEM-1111');
    const puesto = await reservar(a);
    await t.db.query(
      `UPDATE estancia SET fecha_limite_confirmacion = now() - interval '1 second' WHERE id_estancia = $1`,
      [a.id],
    );
    await t.app.get(OcupacionService).liberarNoConfirmadas();
    expect((await estacionado('DEM-2222')).puesto).toBe(puesto);
    await cobrar(a.id);

    expect((await salir('DEM-1111').expect(409)).body.codigo).toBe(
      'INCIDENCIA_PENDIENTE',
    );
    await salirManual(a.id, { motivo: 'Vehículo revisado' }).expect(200);

    expect(await estadoPuesto(puesto)).toBe('OCUPADO');
    const { body } = await t
      .encargado('get', '/encargado/incidencias')
      .expect(200);
    expect(body).toEqual([]);
  });

  it('S12 el vehículo SP sale solo con las tres comprobaciones y el pago (RF-11)', async () => {
    const { id_estancia: id } = await t.leerPlaca('???');
    const { body } = await t
      .encargado('patch', `/entrada/${id}/provisional`, {
        descripcion: 'Kia Rio rojo',
      })
      .expect(200);
    const { body: qr } = await t
      .encargado('post', `/entrada/${id}/qr`)
      .expect(201);
    await t.conductor('post', '/conductor/sesion', qr.token).expect(200);
    const puesto = await reservar({ id, token: qr.token });
    await t
      .encargado('post', `/encargado/estancias/${id}/ocupacion`, {
        codigo_puesto: puesto,
      })
      .expect(200);
    const completas = {
      qr_verificado: true,
      imagen_verificada: true,
      descripcion_verificada: true,
    };
    const motivo = 'Vehículo sin placa';

    expect(
      (await salirManual(id, { motivo, ...completas }).expect(409)).body.codigo,
    ).toBe('PAGO_PENDIENTE');
    await cobrar(id);
    expect((await salir(body.placa).expect(409)).body.codigo).toBe(
      'PLACA_NO_IDENTIFICADA',
    );
    for (const falta of Object.keys(completas)) {
      const r = await salirManual(id, {
        motivo,
        ...completas,
        [falta]: false,
      }).expect(409);
      expect(r.body.codigo).toBe('COMPROBACIONES_INCOMPLETAS');
    }
    await salirManual(id, completas).expect(400);
    await salirManual(id, { motivo, ...completas }).expect(200);

    const [registro] = await auditoria('SALIDA_MANUAL');
    expect(registro).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      id_afectado: id,
    });
    expect(registro.detalle).toContain(motivo);
  });

  it('S13 la salida manual tampoco evita el pago ni la gracia (RN-07, RN-08)', async () => {
    const c = await estacionado();
    const cuerpo = { motivo: 'La cámara no lee la placa' };
    expect((await salirManual(c.id, cuerpo).expect(409)).body.codigo).toBe(
      'PAGO_PENDIENTE',
    );
    await cobrar(c.id);
    await agotarGracia(c.id);
    expect((await salirManual(c.id, cuerpo).expect(409)).body.codigo).toBe(
      'GRACIA_VENCIDA',
    );
  });

  it('S14 el panel lista las estancias dentro con su cobro', async () => {
    const a = await estacionado('DEM-1111');
    await estacionado('DEM-2222');
    await t.ingresarConQr('DEM-3333');
    await cobrar(a.id);
    const { body } = await t
      .encargado('get', '/encargado/estancias')
      .expect(200);
    expect(body.map((e: any) => [e.placa, e.estado, e.pagado])).toEqual(
      expect.arrayContaining([
        ['DEM-1111', 'PAGADA', 1],
        ['DEM-2222', 'ACTIVA', 0],
      ]),
    );
    expect(body).toHaveLength(2);
    await salir('DEM-1111').expect(200);
    expect(
      (await t.encargado('get', '/encargado/estancias').expect(200)).body,
    ).toHaveLength(1);
  });

  it('S15 rechaza datos inválidos, estancias fuera del parqueadero y accesos ajenos', async () => {
    const fuera = await t.ingresarConQr('DEM-9999');
    await liquidar(fuera.id).expect(409);
    const c = await estacionado();
    await liquidar(c.id).expect(200);
    await pagar(c.id, -1).expect(400);
    await pagar(c.id, 1.001).expect(400);
    await pagar(c.id, 1, { metodo: 'CHEQUE' }).expect(400);
    await pagar(c.id, 1, { metodo: 'TARJETA' }).expect(400);
    await liquidar('33333333-3333-4333-8333-333333333333').expect(404);
    for (const ruta of ['liquidacion', 'pagos', 'salida']) {
      await t
        .conductor('post', `/encargado/estancias/${c.id}/${ruta}`, c.token)
        .expect(401);
      await t
        .encargado(
          'post',
          `/encargado/estancias/${c.id}/${ruta}`,
          {},
          'mensual',
        )
        .expect(403);
    }
    await t
      .encargado('get', '/encargado/estancias', undefined, 'mensual')
      .expect(403);
    await t
      .encargado(
        'post',
        '/simulacion/lectura-salida',
        { placa: 'DEM-1234' },
        'mensual',
      )
      .expect(403);
  });
});
