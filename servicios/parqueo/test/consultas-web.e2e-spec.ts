import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';

describe('Consultas para la web', () => {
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

  const actual = async () =>
    (await t.encargado('get', '/entrada/actual').expect(200)).body;

  it('W01 la entrada muestra la última solicitud hasta que el vehículo ingresa', async () => {
    expect(await actual()).toEqual({ estancia: null, qr: null });
    const { id_estancia: id } = await t.leerPlaca('DEM-1234');
    expect(await actual()).toMatchObject({
      estancia: { id_estancia: id, placa: 'DEM-1234', estado: 'SOLICITADA' },
      qr: null,
    });

    const { body } = await t.encargado('post', `/entrada/${id}/qr`).expect(201);
    expect((await actual()).qr).toBe('EMITIDA');
    await t.conductor('post', '/conductor/sesion', body.token).expect(200);
    expect((await actual()).qr).toBe('ABIERTA');
    await t
      .conductor('post', '/conductor/destino', body.token, { id_zona: bloqueB })
      .expect(200);
    expect((await actual()).estancia.puesto.codigo).toBe('B-12');

    await t
      .encargado('post', '/simulacion/talanquera-entrada', { id_estancia: id })
      .expect(200);
    expect(await actual()).toEqual({ estancia: null, qr: null });
  });

  it('W02 muestra la placa en verificación y, por un momento, el parqueadero lleno', async () => {
    const { id_estancia: id } = await t.leerPlaca('D?M-12?4');
    expect((await actual()).estancia).toMatchObject({
      id_estancia: id,
      estado: 'EN_ESPERA',
    });
    await t.limpiar();
    await t.db.query(`UPDATE puesto SET estado = 'OCUPADO'`);
    await t.leerPlaca('DEM-1234');
    expect((await actual()).estancia).toMatchObject({
      estado: 'CANCELADA',
      motivo_cierre: 'PARQUEADERO_LLENO',
    });
    await t.db.query(
      `UPDATE estancia SET fecha_hora_solicitud = now() - interval '31 seconds'`,
    );
    expect((await actual()).estancia).toBeNull();
  });

  it('W03 el registro de acciones muestra lo más reciente primero (RNF-09)', async () => {
    const { id_estancia: id, codigo } = await t.leerPlaca('D?M-12?4');
    await t
      .encargado('patch', `/entrada/${id}/placa`, { placa: 'DEM-1234' })
      .expect(200);

    const { body } = await t
      .encargado('get', '/encargado/auditoria')
      .expect(200);

    expect(body.map((r: any) => r.accion)).toEqual([
      'CORRECCION_PLACA',
      'LECTURA_PLACA_ENTRADA',
    ]);
    expect(body[0]).toMatchObject({
      origen: 'ENCARGADO',
      id_usuario: ID_ENCARGADO,
      codigo_estancia: codigo,
      detalle: 'D?M-12?4 -> DEM-1234',
      fecha_hora: expect.any(String),
    });
  });

  it('W04 cada cuenta consulta solo sus mensualidades', async () => {
    const registrar = (username: string, placa: string) =>
      t.encargado('post', '/mensualidades', {
        username,
        placa,
        metodo: 'EFECTIVO',
      });
    await registrar('mensual01', 'DEM-1234').expect(201);
    await t.db
      .query(`INSERT INTO mensualidad (id_vehiculo, id_usuario, username, fecha_inicio, fecha_fin, valor, metodo_pago)
      SELECT id_vehiculo, '33333333-3333-4333-8333-333333333333', 'otro', now(), now() + interval '1 month', 40, 'EFECTIVO' FROM vehiculo`);

    const { body } = await t
      .encargado('get', '/cuenta/mensualidades', undefined, 'mensual')
      .expect(200);

    expect(body).toEqual([
      expect.objectContaining({
        username: 'mensual01',
        placa: 'DEM-1234',
        vigente: true,
      }),
    ]);
    await t.http().get('/cuenta/mensualidades').expect(401);
  });

  it('W05 la entrada y el registro exigen rol de encargado (RNF-03)', async () => {
    for (const ruta of ['/entrada/actual', '/encargado/auditoria']) {
      await t.http().get(ruta).expect(401);
      await t.encargado('get', ruta, undefined, 'mensual').expect(403);
    }
  });
});
