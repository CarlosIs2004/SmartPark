import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';

const INICIAL = {
  valor_fraccion: 1,
  minutos_fraccion: 60,
  valor_mensualidad: 40,
  minutos_reserva: 5,
  minutos_gracia: 15,
  radio_validacion_m: 10,
};

describe('Panel del encargado', () => {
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

  const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
  const configurar = (cambio: object) =>
    t.encargado('patch', '/configuracion', cambio);
  const liquidar = (id: string) =>
    t.encargado('post', `/encargado/estancias/${id}/liquidacion`);
  const pagar = (id: string, monto: number) =>
    t.encargado('post', `/encargado/estancias/${id}/pagos`, {
      monto,
      metodo: 'EFECTIVO',
    });
  const salir = (placa: string) =>
    t.encargado('post', '/simulacion/lectura-salida', { placa });
  const contingencia = (cambio: object = {}) =>
    t.encargado('post', '/encargado/contingencia', {
      placa: 'DEM-1234',
      codigo_puesto: 'C-03',
      fecha_hora_ingreso: hace(70).toISOString(),
      ...cambio,
    });
  const estadoPuesto = async (codigo: string) =>
    (
      await t.db.query('SELECT estado FROM puesto WHERE codigo = $1', [codigo])
    )[0].estado;

  describe('Configuración', () => {
    afterEach(() => configurar(INICIAL).expect(200));

    it('C01 muestra los valores y cambia solo los que se envían, con auditoría', async () => {
      expect(
        (await t.encargado('get', '/configuracion').expect(200)).body,
      ).toEqual(INICIAL);

      const { body } = await configurar({
        valor_fraccion: 1.5,
        radio_validacion_m: 15,
      }).expect(200);

      const esperado = {
        ...INICIAL,
        valor_fraccion: 1.5,
        radio_validacion_m: 15,
      };
      expect(body).toEqual(esperado);
      expect(
        (await t.encargado('get', '/configuracion').expect(200)).body,
      ).toEqual(esperado);
      const [registro] = await t.db.query(
        `SELECT * FROM registro_auditoria WHERE accion = 'CONFIGURACION_CAMBIADA'`,
      );
      expect(registro).toMatchObject({
        id_usuario: ID_ENCARGADO,
        origen: 'ENCARGADO',
      });
      expect(registro.detalle).toContain('valor_fraccion: 1 -> 1.5');
      expect(registro.detalle).not.toContain('minutos_reserva');
      const { body: mapa } = await t.http().get('/mapa').expect(200);
      expect(mapa.puestos.every((p: any) => p.radio_validacion_m === 15)).toBe(
        true,
      );
    });

    it('C02 los valores nuevos se aplican al cobro, la reserva y la mensualidad', async () => {
      await configurar({
        valor_fraccion: 0.5,
        minutos_fraccion: 30,
        valor_mensualidad: 35,
        minutos_reserva: 8,
      }).expect(200);
      const c = await t.ingresarConQr('DEM-2222');
      const { body } = await t
        .conductor('post', '/conductor/destino', c.token, { id_zona: bloqueB })
        .expect(200);
      const minutos =
        (new Date(body.fecha_limite_confirmacion).getTime() - Date.now()) /
        60_000;
      expect(minutos).toBeGreaterThan(7.9);
      expect(minutos).toBeLessThanOrEqual(8);
      const { body: e } = await contingencia().expect(201);
      expect((await liquidar(e.id_estancia).expect(200)).body).toMatchObject({
        fracciones: 3,
        total: 1.5,
      });
      const { body: m } = await t
        .encargado('post', '/mensualidades', {
          username: 'mensual01',
          placa: 'DEM-3333',
          metodo: 'EFECTIVO',
        })
        .expect(201);
      expect(m.valor).toBe(35);
    });

    it('C03 un cobro ya calculado mantiene su valor aunque cambie la tarifa', async () => {
      const { body: e } = await contingencia().expect(201);
      expect((await liquidar(e.id_estancia).expect(200)).body.pendiente).toBe(
        2,
      );
      await configurar({ valor_fraccion: 5 }).expect(200);

      await pagar(e.id_estancia, 2).expect(200);

      const [pago] = await t.db.query(
        'SELECT valor_fraccion FROM pago JOIN tarifa USING (id_tarifa)',
      );
      expect(pago.valor_fraccion).toBe('1.00');
    });

    it('C04 los cambios simultáneos dejan una sola tarifa vigente y no pierden ninguno', async () => {
      await t.abrirConexiones();
      await Promise.all([
        configurar({ valor_fraccion: 2 }).expect(200),
        configurar({ valor_mensualidad: 50 }).expect(200),
        configurar({ minutos_gracia: 20 }).expect(200),
        configurar({ radio_validacion_m: 12 }).expect(200),
      ]);
      expect(
        (await t.encargado('get', '/configuracion').expect(200)).body,
      ).toEqual({
        ...INICIAL,
        valor_fraccion: 2,
        valor_mensualidad: 50,
        minutos_gracia: 20,
        radio_validacion_m: 12,
      });
      expect(
        await t.db.query('SELECT * FROM tarifa WHERE vigente_hasta IS NULL'),
      ).toHaveLength(1);
    });

    it('C05 rechaza valores inválidos y accesos ajenos', async () => {
      for (const malo of [
        { valor_fraccion: -1 },
        { valor_fraccion: 1.005 },
        { minutos_fraccion: 0 },
        { minutos_fraccion: 1.5 },
        { minutos_reserva: 0 },
        { minutos_gracia: -1 },
        { radio_validacion_m: 0 },
        { valor_mensualidad: 'x' },
        { valor_fraccion: null },
        {},
      ]) {
        await configurar(malo).expect(400);
      }
      await t.http().get('/configuracion').expect(401);
      await t
        .encargado('patch', '/configuracion', { valor_fraccion: 0 }, 'mensual')
        .expect(403);
    });
  });

  it('C06 atiende a un conductor sin celular de punta a punta, sin sesión QR (RN-09)', async () => {
    const { id_estancia: id } = await t.leerPlaca('DEM-1234');

    const { body } = await t
      .encargado('post', `/entrada/${id}/destino`, { id_zona: bloqueB })
      .expect(200);

    expect(body).toMatchObject({
      destino: 'Bloque B',
      puesto: { codigo: 'B-12', estado: 'EN_RESERVA' },
    });
    const [registro] = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'ASIGNACION_DESDE_PANEL'`,
    );
    expect(registro).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      id_afectado: id,
    });
    await t
      .encargado('post', '/simulacion/talanquera-entrada', { id_estancia: id })
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${id}/ocupacion`, {
        codigo_puesto: 'B-12',
      })
      .expect(200);
    await liquidar(id).expect(200);
    await pagar(id, 1).expect(200);
    await salir('DEM-1234').expect(200);
    expect(await t.db.query('SELECT * FROM sesion_qr')).toHaveLength(0);
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
  });

  it('C07 la asignación desde el panel exige destino válido y rol de encargado', async () => {
    const c = await t.ingresarConQr('DEM-1234');
    const ruta = `/entrada/${c.id}/destino`;
    await t.encargado('post', ruta, { id_zona: 'x' }).expect(400);
    await t.conductor('post', ruta, c.token, { id_zona: bloqueB }).expect(401);
    await t
      .encargado('post', ruta, { id_zona: bloqueB }, 'mensual')
      .expect(403);
    await t.encargado('post', ruta, { id_zona: bloqueB }).expect(200);
    await t.encargado('post', ruta, { id_zona: bloqueB }).expect(409);
  });

  it('C08 carga tres estancias de la planilla con la marca «contingencia» (RN-10, RNF-09)', async () => {
    const filas = [
      ['DEM-1111', 'A-01'],
      ['DEM-2222', 'B-10'],
      ['dem3333', 'C-03'],
    ];
    for (const [placa, codigo_puesto] of filas) {
      const { body } = await contingencia({ placa, codigo_puesto }).expect(201);
      expect(body).toMatchObject({
        estado: 'ACTIVA',
        ocupacion: 'CONFIRMADA',
        es_contingencia: true,
        puesto: { codigo: codigo_puesto, estado: 'OCUPADO' },
      });
    }
    const { body: dentro } = await t
      .encargado('get', '/encargado/estancias')
      .expect(200);
    expect(dentro).toHaveLength(3);
    expect(dentro.every((e: any) => e.es_contingencia)).toBe(true);
    const registros = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'CONTINGENCIA'`,
    );
    expect(registros).toHaveLength(3);
    expect(registros[0]).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
    });
    expect((await t.leerPlaca('DEM-4444')).es_contingencia).toBe(false);
  });

  it('C09 una estancia de contingencia cobra desde la hora anotada y sale normalmente', async () => {
    const { body: e } = await contingencia().expect(201);
    expect((await liquidar(e.id_estancia).expect(200)).body).toMatchObject({
      minutos: 70,
      total: 2,
    });
    await pagar(e.id_estancia, 2).expect(200);
    await salir('DEM-1234').expect(200);
    expect(await estadoPuesto('C-03')).toBe('DISPONIBLE');
  });

  it('C10 la mensualidad cuenta solo si estaba vigente a la hora anotada', async () => {
    await t
      .encargado('post', '/mensualidades', {
        username: 'mensual01',
        placa: 'DEM-1234',
        metodo: 'EFECTIVO',
      })
      .expect(201);
    expect((await contingencia().expect(201)).body.es_mensual).toBe(false);
    await t.limpiar();
    await t
      .encargado('post', '/mensualidades', {
        username: 'mensual01',
        placa: 'DEM-1234',
        metodo: 'EFECTIVO',
      })
      .expect(201);
    await t.db.query(
      `UPDATE mensualidad SET fecha_inicio = now() - interval '2 hours'`,
    );
    expect((await contingencia().expect(201)).body.es_mensual).toBe(true);
  });

  it('C11 rechaza puestos tomados, placas ya adentro, horas futuras y datos inválidos', async () => {
    await contingencia().expect(201);
    expect(
      (await contingencia({ placa: 'DEM-2222' }).expect(409)).body.codigo,
    ).toBe('PUESTO_NO_DISPONIBLE');
    await contingencia({ codigo_puesto: 'C-04' }).expect(409);
    expect(await estadoPuesto('C-04')).toBe('DISPONIBLE');
    const otra = { placa: 'DEM-2222', codigo_puesto: 'C-04' };
    await contingencia({ ...otra, codigo_puesto: 'Z-99' }).expect(404);
    await contingencia({
      ...otra,
      fecha_hora_ingreso: hace(-5).toISOString(),
    }).expect(400);
    await contingencia({ ...otra, fecha_hora_ingreso: '08:30' }).expect(400);
    await contingencia({ ...otra, placa: 'XX' }).expect(400);
    await t
      .encargado('post', '/encargado/contingencia', {}, 'mensual')
      .expect(403);
  });
});
