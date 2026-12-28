import { Client } from 'pg';
import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';
import { CONEXION } from './base-de-pruebas';

const TIPOS = [
  'PUESTO_OCUPADO',
  'PUESTO_DANADO',
  'PUESTO_MAL_ASIGNADO',
  'UBICACION_NO_VALIDADA',
  'OTRO',
];

describe('Novedades del conductor', () => {
  let t: AppDePruebas;
  let bloqueB: string;

  beforeAll(async () => {
    t = await AppDePruebas.crear();
    [{ id_zona: bloqueB }] = await t.db.query(
      `SELECT id_zona FROM zona WHERE nombre = 'Bloque B'`,
    );
  }, 60000);
  beforeEach(() => t.limpiar());
  afterAll(() => t?.cerrar());

  const dentro = async (placa = 'DEM-1234') => {
    const c = await t.ingresarConQr(placa);
    const { body } = await t
      .conductor('post', '/conductor/destino', c.token, { id_zona: bloqueB })
      .expect(200);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', {
        id_estancia: c.id,
      })
      .expect(200);
    return { ...c, puesto: body.puesto.codigo as string };
  };
  const manual = (id: string, codigo_puesto: string) =>
    t.encargado('post', `/encargado/estancias/${id}/ocupacion`, {
      codigo_puesto,
    });
  const estacionado = async (placa?: string) => {
    const c = await dentro(placa);
    await manual(c.id, c.puesto).expect(200);
    return c;
  };
  const reportar = (
    token: string,
    tipo: string,
    observacion = 'Lo que vi en el puesto',
  ) =>
    t.conductor('post', '/conductor/novedades', token, { tipo, observacion });
  const mias = async (token: string) =>
    (await t.conductor('get', '/conductor/novedades', token).expect(200)).body;
  const incidencias = async () =>
    (await t.encargado('get', '/encargado/incidencias').expect(200)).body;
  const revisar = (id: string) =>
    t.encargado('post', `/encargado/incidencias/${id}/revision`);
  const resolver = (id: string, solucion = 'Atendida en sitio') =>
    t.encargado('post', `/encargado/incidencias/${id}/resolucion`, {
      solucion,
    });
  const vencer = async (id: string) => {
    await t.db.query(
      `UPDATE estancia SET fecha_limite_confirmacion = now() - interval '1 second'
      WHERE id_estancia = $1 AND fecha_limite_confirmacion IS NOT NULL`,
      [id],
    );
    await t.esperarTemporizador();
  };
  const fila = async (id: string) =>
    (
      await t.db.query('SELECT * FROM estancia WHERE id_estancia = $1', [id])
    )[0];
  const estadoPuesto = async (codigo: string) =>
    (
      await t.db.query('SELECT estado FROM puesto WHERE codigo = $1', [codigo])
    )[0].estado;

  it.each(TIPOS)(
    'N01 %s: pendiente en el panel, en revisión y resuelta para el conductor (RF-23, CP-15)',
    async (tipo) => {
      const c = await estacionado();
      await reportar(c.token, tipo, 'Hay un vidrio roto').expect(201);

      expect(await incidencias()).toEqual([
        expect.objectContaining({
          tipo,
          origen: 'CONDUCTOR',
          estado: 'PENDIENTE',
          observacion: 'Hay un vidrio roto',
          placa: 'DEM-1234',
          puesto: c.puesto,
          id_estancia: c.id,
          fecha_reporte: expect.any(String),
        }),
      ]);
      const [{ id_incidencia: id }] = await incidencias();
      expect(await mias(c.token)).toEqual([
        expect.objectContaining({
          id_incidencia: id,
          tipo,
          estado: 'PENDIENTE',
          solucion: null,
        }),
      ]);
      await revisar(id).expect(200);
      expect((await mias(c.token))[0].estado).toBe('EN_REVISION');
      expect((await incidencias())[0].estado).toBe('EN_REVISION');

      await resolver(id, 'Se limpió el puesto').expect(200);

      expect((await mias(c.token))[0]).toMatchObject({
        estado: 'RESUELTA',
        solucion: 'Se limpió el puesto',
      });
      expect(await incidencias()).toEqual([]);
      const [registro] = await t.db.query(
        `SELECT * FROM registro_auditoria WHERE accion = 'INCIDENCIA_RESUELTA'`,
      );
      expect(registro).toMatchObject({
        id_usuario: ID_ENCARGADO,
        entidad_afectada: 'INCIDENCIA',
        id_afectado: id,
      });
      await resolver(id).expect(409);
      await revisar(id).expect(409);
    },
  );

  it('N02 «no se pudo validar la ubicación» conserva el puesto y el encargado lo confirma (RN-04, RN-12, CP-15)', async () => {
    const c = await dentro();
    await reportar(c.token, 'UBICACION_NO_VALIDADA').expect(201);
    await vencer(c.id);

    expect((await fila(c.id)).ocupacion).toBe('PENDIENTE');
    expect(await estadoPuesto(c.puesto)).toBe('EN_RESERVA');
    expect((await dentro('DEM-2222')).puesto).not.toBe(c.puesto);

    await manual(c.id, c.puesto).expect(200);
    expect(await estadoPuesto(c.puesto)).toBe('OCUPADO');
    expect((await mias(c.token))[0]).toMatchObject({
      estado: 'RESUELTA',
      solucion: `Puesto ${c.puesto} confirmado por el encargado`,
    });
  });

  it('N03 si el encargado la resuelve sin confirmar el puesto, el tiempo de reserva vuelve a correr', async () => {
    const c = await dentro();
    await reportar(c.token, 'UBICACION_NO_VALIDADA').expect(201);
    await reportar(c.token, 'UBICACION_NO_VALIDADA').expect(201);
    const [a, b] = await incidencias();
    await resolver(a.id_incidencia).expect(200);
    expect((await fila(c.id)).fecha_limite_confirmacion).toBeNull();

    await resolver(b.id_incidencia).expect(200);

    const limite =
      (await fila(c.id)).fecha_limite_confirmacion.getTime() - Date.now();
    expect(limite).toBeGreaterThan(290_000);
    expect(limite).toBeLessThanOrEqual(300_000);
    await vencer(c.id);
    expect(await estadoPuesto(c.puesto)).toBe('DISPONIBLE');
  });

  it('N04 el conductor puede confirmar si recupera la señal después de reportar', async () => {
    const c = await dentro();
    await reportar(c.token, 'UBICACION_NO_VALIDADA').expect(201);
    const [p] = await t.db.query(
      'SELECT coord_x::float x, coord_y::float y FROM puesto WHERE codigo = $1',
      [c.puesto],
    );
    await t
      .conductor('post', '/conductor/ubicacion', c.token, {
        ...p,
        precision_m: 5,
      })
      .expect(200);
    await t.db.query(
      `UPDATE ubicacion_temporal SET estable_desde = now() - interval '61 seconds'`,
    );
    await t.conductor('post', '/conductor/ocupacion', c.token, {}).expect(200);
    expect(await estadoPuesto(c.puesto)).toBe('OCUPADO');
  });

  it('N05 puesto ocupado por otro vehículo: recibe el siguiente más cercano y tiempo nuevo (RN-03, CP-15)', async () => {
    const c = await dentro();
    expect(c.puesto).toBe('B-12');
    await t.db.query(
      `UPDATE estancia SET fecha_limite_confirmacion = now() + interval '10 seconds'`,
    );

    const { body } = await reportar(c.token, 'PUESTO_OCUPADO').expect(201);

    expect(body.estancia.puesto).toMatchObject({
      codigo: 'B-13',
      estado: 'EN_RESERVA',
    });
    expect(
      new Date(body.estancia.fecha_limite_confirmacion).getTime(),
    ).toBeGreaterThan(Date.now() + 290_000);
    expect(await estadoPuesto('B-12')).toBe('OCUPADO');
    expect(await incidencias()).toEqual([
      expect.objectContaining({ tipo: 'PUESTO_OCUPADO', puesto: 'B-12' }),
    ]);
    expect((await dentro('DEM-2222')).puesto).not.toBe('B-12');
  });

  it('N11 repetir el envío no toma también el puesto nuevo', async () => {
    const c = await dentro();
    const enviar = () =>
      t.conductor('post', '/conductor/novedades', c.token, {
        tipo: 'PUESTO_OCUPADO',
        observacion: 'Hay un auto',
        codigo_puesto: 'B-12',
      });
    await t.abrirConexiones();
    const r = await Promise.all([enviar(), enviar(), enviar()]);
    expect(r.map((x) => x.status).sort((x, y) => x - y)).toEqual([
      201, 409, 409,
    ]);
    expect(await estadoPuesto('B-13')).toBe('EN_RESERVA');
    expect(await incidencias()).toHaveLength(1);
  });

  it('N06 al resolver, el puesto vuelve a «Disponible» solo si nadie está registrado ahí (RN-03)', async () => {
    const intruso = await estacionado('DEM-1111');
    const a = await dentro('DEM-2222');
    await reportar(a.token, 'PUESTO_OCUPADO').expect(201);
    const [i] = await incidencias();
    await manual(intruso.id, a.puesto).expect(200);
    await resolver(i.id_incidencia, 'Era el DEM-1111').expect(200);
    expect(await estadoPuesto(a.puesto)).toBe('OCUPADO');

    const b = await dentro('DEM-3333');
    await reportar(b.token, 'PUESTO_OCUPADO').expect(201);
    expect(await estadoPuesto(b.puesto)).toBe('OCUPADO');
    const otra = (await incidencias()).find((x: any) => x.placa === 'DEM-3333');
    await resolver(otra.id_incidencia, 'El vehículo se fue').expect(200);
    expect(await estadoPuesto(b.puesto)).toBe('DISPONIBLE');
  });

  it('N07 sin otro puesto libre, queda sin puesto y el encargado lo ve', async () => {
    const c = await dentro();
    await t.db.query(
      `UPDATE puesto SET estado = 'OCUPADO' WHERE estado = 'DISPONIBLE'`,
    );

    const { body } = await reportar(c.token, 'PUESTO_OCUPADO').expect(201);

    expect(body.estancia).toMatchObject({
      estado: 'ACTIVA',
      ocupacion: 'NO_CONFIRMADA',
      puesto: null,
    });
    expect(await estadoPuesto(c.puesto)).toBe('OCUPADO');
    expect(await incidencias()).toHaveLength(1);
  });

  it('N08 una novedad abierta impide la salida automática y sigue abierta si trata del puesto (RF-11)', async () => {
    const c = await estacionado();
    await reportar(c.token, 'PUESTO_DANADO').expect(201);
    const [i] = await incidencias();
    await revisar(i.id_incidencia).expect(200);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/liquidacion`)
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/pagos`, {
        monto: 1,
        metodo: 'EFECTIVO',
      })
      .expect(200);
    const { body } = await t
      .encargado('post', '/simulacion/lectura-salida', { placa: 'DEM-1234' })
      .expect(409);
    expect(body.codigo).toBe('INCIDENCIA_PENDIENTE');

    await t
      .encargado('post', `/encargado/estancias/${c.id}/salida`, {
        motivo: 'Revisado',
      })
      .expect(200);

    expect(await incidencias()).toHaveLength(1);
    await resolver(i.id_incidencia).expect(200);
    expect(await estadoPuesto(c.puesto)).toBe('DISPONIBLE');
  });

  it('N09 cada conductor ve solo sus novedades (RNF-04)', async () => {
    const a = await dentro('DEM-1111');
    const b = await dentro('DEM-2222');
    await reportar(a.token, 'OTRO').expect(201);
    expect(await mias(b.token)).toEqual([]);
  });

  it('N10 rechaza datos inválidos, estancias fuera y accesos ajenos', async () => {
    const fuera = await t.ingresarConQr('DEM-9999');
    await reportar(fuera.token, 'OTRO').expect(409);
    const c = await dentro();
    await reportar(c.token, 'INVENTADO').expect(400);
    await reportar(c.token, 'OTRO', '').expect(400);
    await reportar(c.token, 'OTRO', 'x'.repeat(301)).expect(400);
    await reportar(c.token, 'OTRO').expect(201);
    const [i] = await incidencias();
    await resolver(i.id_incidencia, '').expect(400);
    await resolver('33333333-3333-4333-8333-333333333333').expect(404);
    await t
      .conductor(
        'post',
        `/encargado/incidencias/${i.id_incidencia}/resolucion`,
        c.token,
        { solucion: 'x' },
      )
      .expect(401);
    await t.http().post('/conductor/novedades').expect(401);
  });

  const releer = (placa: string) =>
    t.encargado('post', '/simulacion/lectura-entrada', { placa });

  it('N11 una placa que ya está dentro no vuelve a ingresar y alerta al encargado', async () => {
    const c = await dentro();

    const { body } = await releer('dem1234').expect(409);
    expect(body.message).toBe('La placa ya tiene una estancia en curso');
    await releer('DEM-1234').expect(409);

    const abiertas = await incidencias();
    expect(abiertas).toHaveLength(1);
    expect(abiertas[0]).toMatchObject({
      origen: 'SISTEMA',
      tipo: 'PLACA_YA_DENTRO',
      estado: 'PENDIENTE',
      id_estancia: c.id,
      placa: 'DEM-1234',
      puesto: c.puesto,
    });
    expect(await t.db.query('SELECT * FROM estancia')).toHaveLength(1);
    const registro = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'INGRESO_RECHAZADO'`,
    );
    expect(registro).toHaveLength(1);
    expect(registro[0]).toMatchObject({
      id_afectado: c.id,
      id_usuario: ID_ENCARGADO,
      origen: 'SIMULADO',
    });
    // It is for the attendant: the driver did not report it.
    expect(await mias(c.token)).toEqual([]);
  });

  it('N12 confirmar el puesto no cierra esa alerta; el encargado sí', async () => {
    const c = await dentro();
    await releer('DEM-1234').expect(409);
    await manual(c.id, c.puesto).expect(200);

    const [alerta] = await incidencias();
    expect(alerta.tipo).toBe('PLACA_YA_DENTRO');
    await resolver(alerta.id_incidencia).expect(200);
    expect(await incidencias()).toEqual([]);
    expect(await estadoPuesto(c.puesto)).toBe('OCUPADO');

    await releer('DEM-1234').expect(409);
    expect(await incidencias()).toHaveLength(1);
  });

  it('N13 con esa alerta abierta la salida es manual y la cierra; después puede volver a ingresar', async () => {
    const c = await estacionado();
    await releer('DEM-1234').expect(409);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/liquidacion`)
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/pagos`, {
        monto: 1,
        metodo: 'EFECTIVO',
      })
      .expect(200);
    const { body } = await t
      .encargado('post', '/simulacion/lectura-salida', { placa: 'DEM-1234' })
      .expect(409);
    expect(body.codigo).toBe('INCIDENCIA_PENDIENTE');
    await t
      .encargado('post', `/encargado/estancias/${c.id}/salida`, {
        motivo: 'Vehículo revisado',
      })
      .expect(200);
    expect(await incidencias()).toEqual([]);
    await releer('DEM-1234').expect(201);
    expect(await incidencias()).toEqual([]);
  });

  it('N14 no alerta si el vehículo aún no ingresó ni al corregir una placa a mano', async () => {
    const enLaEntrada = await t.ingresarConQr('DEM-1111');
    await t
      .conductor('post', '/conductor/destino', enLaEntrada.token, {
        id_zona: bloqueB,
      })
      .expect(200);
    await releer('DEM-1111').expect(409);

    await dentro('DEM-2222');
    const { id_estancia } = await t.leerPlaca('???');
    await t
      .encargado('patch', `/entrada/${id_estancia}/placa`, {
        placa: 'DEM-2222',
      })
      .expect(409);
    expect(await incidencias()).toEqual([]);
  });

  it('N15 dos lecturas y una salida a la vez dejan un estado coherente', async () => {
    for (let i = 0; i < 5; i++) {
      const c = await estacionado(`DEM-300${i}`);
      await t
        .encargado('post', `/encargado/estancias/${c.id}/liquidacion`)
        .expect(200);
      await t
        .encargado('post', `/encargado/estancias/${c.id}/pagos`, {
          monto: 1,
          metodo: 'EFECTIVO',
        })
        .expect(200);
      const r = await Promise.all([
        releer(`DEM-300${i}`),
        t.encargado('post', `/encargado/estancias/${c.id}/salida`, {
          motivo: 'Revisado',
        }),
        releer(`DEM-300${i}`),
      ]);
      expect(r.filter((x) => x.status >= 500)).toEqual([]);
      expect(r[1].status).toBe(200);
    }
    expect(await incidencias()).toEqual([]);
  });

  it('N16 la alerta no se pierde si el puesto cambia mientras se lee la placa', async () => {
    const c = await estacionado();
    const mover = new Client(CONEXION);
    await mover.connect();
    try {
      await mover.query('BEGIN');
      // Like every operation: it locks the stay first and changes it later.
      await mover.query(
        'SELECT 1 FROM estancia WHERE id_estancia = $1 FOR UPDATE',
        [c.id],
      );
      const lectura = releer('DEM-1234').then((r) => r);
      // Until the reading waits for the stay that is being changed.
      for (let i = 0; i < 100; i++) {
        const [{ n }] = await t.db.query(
          `SELECT count(*)::int AS n FROM pg_stat_activity
           WHERE datname = 'parqueo_test' AND wait_event_type = 'Lock'`,
        );
        if (n > 0) break;
        await new Promise((listo) => setTimeout(listo, 50));
      }
      await mover.query(
        `UPDATE estancia SET id_puesto_ocupado =
           (SELECT id_puesto FROM puesto WHERE codigo = 'C-06')
         WHERE id_estancia = $1`,
        [c.id],
      );
      await mover.query('COMMIT');
      expect((await lectura).status).toBe(409);
    } finally {
      await mover.end();
    }
    const abiertas = await incidencias();
    expect(abiertas).toHaveLength(1);
    expect(abiertas[0]).toMatchObject({
      tipo: 'PLACA_YA_DENTRO',
      puesto: 'C-06',
    });
  });

  it('N17 si el vehículo cambia de puesto, la alerta lo sigue y no se repite', async () => {
    const c = await estacionado();
    await releer('DEM-1234').expect(409);
    await manual(c.id, 'C-06').expect(200);
    await releer('DEM-1234').expect(409);

    const abiertas = await incidencias();
    expect(abiertas).toHaveLength(1);
    expect(abiertas[0].puesto).toBe('C-06');
  });

  it('N18 si perdió su puesto sin confirmarlo, la alerta no señala uno ajeno', async () => {
    const c = await dentro();
    await releer('DEM-1234').expect(409);
    await vencer(c.id);
    const alerta = (await incidencias()).find(
      (i: { tipo: string }) => i.tipo === 'PLACA_YA_DENTRO',
    );
    expect(alerta).toMatchObject({ puesto: null, placa: 'DEM-1234' });
  });
});
