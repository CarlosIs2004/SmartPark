import { AppDePruebas, ID_ENCARGADO, ID_MENSUAL } from './app-de-pruebas';

describe('Mensualidades', () => {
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

  const registrar = (extra: object = {}) =>
    t.encargado('post', '/mensualidades', {
      username: 'mensual01',
      placa: 'DEM-1234',
      metodo: 'EFECTIVO',
      ...extra,
    });
  const estacionado = async (placa = 'DEM-1234') => {
    const c = await t.ingresarConQr(placa);
    const { body } = await t
      .conductor('post', '/conductor/destino', c.token, { id_zona: bloqueB })
      .expect(200);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', {
        id_estancia: c.id,
      })
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${c.id}/ocupacion`, {
        codigo_puesto: body.puesto.codigo,
      })
      .expect(200);
    return c;
  };
  const hace = (minutos: number) => new Date(Date.now() - minutos * 60_000);
  const vence = (fin: Date) =>
    t.db.query(
      `UPDATE mensualidad SET fecha_inicio = $1::timestamptz - interval '1 month', fecha_fin = $1`,
      [fin],
    );
  const ingreso = (id: string, fecha: Date) =>
    t.db.query(
      'UPDATE estancia SET fecha_hora_ingreso = $2 WHERE id_estancia = $1',
      [id, fecha],
    );
  const liquidar = (id: string) =>
    t.encargado('post', `/encargado/estancias/${id}/liquidacion`);
  const salir = (placa = 'DEM-1234') =>
    t.encargado('post', '/simulacion/lectura-salida', { placa });

  it('M01 registra la mensualidad con el valor vigente, por un mes desde el pago (RF-21, RNF-09)', async () => {
    const { body } = await registrar({
      placa: 'dem1234',
      metodo: 'TRANSFERENCIA',
      referencia: 'TR-7',
    }).expect(201);

    expect(body).toMatchObject({
      placa: 'DEM-1234',
      username: 'mensual01',
      valor: 40,
      vigente: true,
    });
    const [m] = await t.db.query('SELECT * FROM mensualidad');
    expect(m).toMatchObject({
      id_usuario: ID_MENSUAL,
      valor: '40.00',
      metodo_pago: 'TRANSFERENCIA',
      referencia: 'TR-7',
    });
    expect(Math.abs(Date.now() - m.fecha_inicio.getTime())).toBeLessThan(5000);
    const [{ fin }] = await t.db.query(
      `SELECT fecha_inicio + interval '1 month' AS fin FROM mensualidad`,
    );
    expect(m.fecha_fin).toEqual(fin);
    const [registro] = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'MENSUALIDAD_REGISTRADA'`,
    );
    expect(registro).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      entidad_afectada: 'MENSUALIDAD',
      id_afectado: m.id_mensualidad,
    });
    const { body: lista } = await t
      .encargado('get', '/mensualidades')
      .expect(200);
    expect(lista).toEqual([body]);
  });

  it('M02 solo acepta cuentas verificadas y existentes en Identidad (RF-21)', async () => {
    expect(
      (await registrar({ username: 'sinverificar' }).expect(409)).body.codigo,
    ).toBe('CUENTA_NO_VERIFICADA');
    await registrar({ username: 'nadie' }).expect(404);
    expect(await t.db.query('SELECT * FROM mensualidad')).toHaveLength(0);
  });

  it('M03 no cobra dos veces el mismo período, ni con peticiones simultáneas', async () => {
    await t.abrirConexiones();
    const r = await Promise.all(Array.from({ length: 6 }, () => registrar()));
    expect(r.map((x) => x.status).sort((x, y) => x - y)).toEqual([
      201, 409, 409, 409, 409, 409,
    ]);
    await vence(hace(1));
    await registrar().expect(201);
  });

  it('M04 vigente: la estancia es mensual y sale con la placa, sin cobro (RF-22, CP-14)', async () => {
    await registrar().expect(201);
    const c = await estacionado();
    await ingreso(c.id, hace(300));
    const propia = await t
      .conductor('get', '/conductor/estancia', c.token)
      .expect(200);
    expect(propia.body.es_mensual).toBe(true);
    expect((await liquidar(c.id).expect(409)).body.codigo).toBe(
      'MENSUALIDAD_VIGENTE',
    );
    const { body } = await t
      .encargado('get', '/encargado/estancias')
      .expect(200);
    expect(body[0]).toMatchObject({ es_mensual: true, pagado: 0 });
    expect(new Date(body[0].mensualidad_hasta).getTime()).toBeGreaterThan(
      Date.now(),
    );

    expect((await salir().expect(200)).body.estado).toBe('CERRADA');
    expect(await t.db.query('SELECT * FROM pago')).toHaveLength(0);
  });

  it('M05 vencida al ingresar: se trata como ocasional y paga todo (RN-11, CP-14)', async () => {
    await registrar().expect(201);
    await vence(hace(1));
    const c = await estacionado();
    await ingreso(c.id, hace(70));
    expect(
      (await t.conductor('get', '/conductor/estancia', c.token).expect(200))
        .body.es_mensual,
    ).toBe(false);
    expect((await salir().expect(409)).body.codigo).toBe('PAGO_PENDIENTE');
    expect((await liquidar(c.id).expect(200)).body).toMatchObject({
      minutos: 70,
      total: 2,
    });
  });

  it('M06 vence durante la estancia: paga solo el tiempo posterior (RN-11)', async () => {
    await registrar().expect(201);
    const c = await estacionado();
    await ingreso(c.id, hace(600));
    await vence(hace(70));

    expect((await salir().expect(409)).body.codigo).toBe('PAGO_PENDIENTE');
    const { body } = await liquidar(c.id).expect(200);
    expect(body).toMatchObject({
      minutos: 70,
      fracciones: 2,
      total: 2,
      pendiente: 2,
    });
    await t
      .encargado('post', `/encargado/estancias/${c.id}/pagos`, {
        monto: 2,
        metodo: 'EFECTIVO',
      })
      .expect(200);
    await salir().expect(200);
  });

  it('M07 comprar la mensualidad estando dentro no perdona el tiempo ya usado', async () => {
    const c = await estacionado();
    await ingreso(c.id, hace(70));
    await registrar().expect(201);
    expect((await salir().expect(409)).body.codigo).toBe('PAGO_PENDIENTE');
    expect((await liquidar(c.id).expect(200)).body.total).toBe(2);
  });

  it('M10 renovar entre la liquidación y el pago deja la estancia cubierta', async () => {
    await registrar().expect(201);
    const c = await estacionado();
    await ingreso(c.id, hace(600));
    await vence(hace(70));
    await liquidar(c.id).expect(200);
    await registrar().expect(201);

    const { body } = await t
      .encargado('post', `/encargado/estancias/${c.id}/pagos`, {
        monto: 1,
        metodo: 'EFECTIVO',
      })
      .expect(409);

    expect(body.codigo).toBe('MENSUALIDAD_VIGENTE');
    await salir().expect(200);
  });

  it('M08 la placa de otro vehículo no usa la mensualidad', async () => {
    await registrar().expect(201);
    const c = await estacionado('DEM-2222');
    expect(
      (await t.conductor('get', '/conductor/estancia', c.token).expect(200))
        .body.es_mensual,
    ).toBe(false);
    await salir('DEM-2222').expect(409);
  });

  it('M09 rechaza datos inválidos y accesos ajenos', async () => {
    await registrar({ placa: 'XX' }).expect(400);
    await registrar({ metodo: 'CHEQUE' }).expect(400);
    await registrar({ metodo: 'TARJETA' }).expect(400);
    await t.http().get('/mensualidades').expect(401);
    await t
      .encargado('get', '/mensualidades', undefined, 'mensual')
      .expect(403);
    await t.encargado('post', '/mensualidades', {}, 'mensual').expect(403);
  });

  it('el mes de vigencia se cuenta en UTC, sea cual sea la zona del servidor', async () => {
    const { body } = await t
      .encargado('post', '/mensualidades', {
        username: 'mensual01',
        placa: 'DEM-1234',
        metodo: 'EFECTIVO',
      })
      .expect(201);
    const [{ fin }] = await t.db.query(
      `SELECT ($1::timestamptz AT TIME ZONE 'UTC' + interval '1 month') AT TIME ZONE 'UTC' AS fin`,
      [body.fecha_inicio],
    );
    expect(body.fecha_fin).toBe(fin.toISOString());
  });
});
