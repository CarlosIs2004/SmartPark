import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';

describe('Ingreso: placa y QR', () => {
  let t: AppDePruebas;

  beforeAll(async () => {
    t = await AppDePruebas.crear();
  }, 60000);
  beforeEach(() => t.limpiar());
  afterAll(() => t?.cerrar());

  it('E01 una lectura válida crea la solicitud y queda marcada como simulada (RF-01, RF-20)', async () => {
    const estancia = await t.leerPlaca(' dem1234 ');

    expect(estancia).toMatchObject({
      placa: 'DEM-1234',
      estado: 'SOLICITADA',
      puesto: null,
    });
    expect(estancia.codigo).toMatch(/^E-\d{3,}$/);
    const [registro] = await t.db.query('SELECT * FROM registro_auditoria');
    expect(registro).toMatchObject({
      accion: 'LECTURA_PLACA_ENTRADA',
      origen: 'SIMULADO',
      id_usuario: ID_ENCARGADO,
      id_afectado: estancia.id_estancia,
    });
  });

  it('E02 una lectura ilegible queda en espera, aparece en el panel y no entrega QR (RF-02, RN-06)', async () => {
    const estancia = await t.leerPlaca('DEM-1?34');
    expect(estancia).toMatchObject({
      estado: 'EN_ESPERA',
      placa: null,
      placa_leida: 'DEM-1?34',
    });

    await t
      .encargado('post', `/entrada/${estancia.id_estancia}/qr`)
      .expect(409);
    const { body } = await t.encargado('get', '/entrada/en-espera').expect(200);
    expect(body.map((e: { id_estancia: string }) => e.id_estancia)).toEqual([
      estancia.id_estancia,
    ]);
  });

  it('E03 el encargado corrige la placa, se registra la intervención y ya hay QR (CP-04, RNF-09)', async () => {
    const { id_estancia } = await t.leerPlaca('???');

    const { body } = await t
      .encargado('patch', `/entrada/${id_estancia}/placa`, {
        placa: 'DEM-1234',
      })
      .expect(200);

    expect(body).toMatchObject({ estado: 'SOLICITADA', placa: 'DEM-1234' });
    const registros = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'CORRECCION_PLACA'`,
    );
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      id_afectado: id_estancia,
    });
    await t.encargado('post', `/entrada/${id_estancia}/qr`).expect(201);
  });

  it('E04 un vehículo sin placa recibe un identificador SP con su descripción (RF-02)', async () => {
    const { id_estancia } = await t.leerPlaca('');

    const { body } = await t
      .encargado('patch', `/entrada/${id_estancia}/provisional`, {
        descripcion: 'Kia Rio rojo',
      })
      .expect(200);

    expect(body.placa).toMatch(/^SP-\d+$/);
    const [vehiculo] = await t.db.query('SELECT * FROM vehiculo');
    expect(vehiculo).toMatchObject({
      es_provisional: true,
      descripcion: 'Kia Rio rojo',
    });
  });

  it('E05 el QR lleva un token aleatorio: ni la placa ni el token quedan guardados (RF-03)', async () => {
    const { id_estancia } = await t.leerPlaca('DEM-1234');

    const { body } = await t
      .encargado('post', `/entrada/${id_estancia}/qr`)
      .expect(201);

    expect(Object.keys(body)).toEqual(['token']);
    expect(body.token).toMatch(/^[\w-]{43}$/);
    const [sesion] = await t.db.query('SELECT * FROM sesion_qr');
    expect(sesion.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(sesion)).not.toContain(body.token);
  });

  it('E06 el conductor abre su solicitud y puede recargarla (RF-04)', async () => {
    const { token } = await t.ingresarConQr('DEM-1234');

    for (let i = 0; i < 2; i++) {
      const { body } = await t
        .conductor('get', '/conductor/estancia', token)
        .expect(200);
      expect(body).toMatchObject({ placa: 'DEM-1234', estado: 'SOLICITADA' });
    }
  });

  it('E07 cada token ve solo su estancia; uno falso, revocado o sin escanear se rechaza (CP-06, RNF-04)', async () => {
    const a = await t.ingresarConQr('DEM-1111');
    const b = await t.ingresarConQr('DEM-2222');
    const { body } = await t
      .conductor('get', '/conductor/estancia', b.token)
      .expect(200);
    expect(body.placa).toBe('DEM-2222');

    await t.conductor('get', '/conductor/estancia', 'x'.repeat(43)).expect(401);
    await t.http().get('/conductor/estancia').expect(401);
    const c = await t.leerPlaca('DEM-3333');
    const qr = await t
      .encargado('post', `/entrada/${c.id_estancia}/qr`)
      .expect(201);
    await t.conductor('get', '/conductor/estancia', qr.body.token).expect(401);
    await t.db.query(
      `UPDATE sesion_qr SET estado = 'REVOCADA' WHERE id_estancia = $1`,
      [a.id],
    );
    await t.conductor('get', '/conductor/estancia', a.token).expect(401);
    await t.conductor('post', '/conductor/sesion', a.token).expect(401);
  });

  it('E08 volver a emitir el QR anula el anterior, y no se emite otro si ya se escaneó', async () => {
    const { id_estancia } = await t.leerPlaca('DEM-1234');
    const uno = await t
      .encargado('post', `/entrada/${id_estancia}/qr`)
      .expect(201);
    const dos = await t
      .encargado('post', `/entrada/${id_estancia}/qr`)
      .expect(201);

    await t.conductor('post', '/conductor/sesion', uno.body.token).expect(401);
    await t.conductor('post', '/conductor/sesion', dos.body.token).expect(200);
    await t.encargado('post', `/entrada/${id_estancia}/qr`).expect(409);
  });

  it('E09 «Esta no es mi placa» pausa la solicitud desde la entrada y desde el celular (RF-02)', async () => {
    const { id_estancia } = await t.leerPlaca('DEM-1111');
    const entrada = await t
      .encargado('post', `/entrada/${id_estancia}/placa-incorrecta`)
      .expect(200);
    expect(entrada.body).toMatchObject({ estado: 'EN_ESPERA', placa: null });

    const { id, token } = await t.ingresarConQr('DEM-2222');
    await t.conductor('post', '/conductor/placa-incorrecta', token).expect(200);
    await t
      .encargado('patch', `/entrada/${id}/placa`, { placa: 'DEM-3333' })
      .expect(200);
    const { body } = await t
      .conductor('get', '/conductor/estancia', token)
      .expect(200);
    expect(body).toMatchObject({ estado: 'SOLICITADA', placa: 'DEM-3333' });
  });

  it('E10 una placa con estancia en curso no puede volver a ingresar ni usarse en una corrección', async () => {
    const { id_estancia } = await t.leerPlaca('DEM-1234');
    await t.db.query(
      `UPDATE estancia SET estado = 'ACTIVA' WHERE id_estancia = $1`,
      [id_estancia],
    );

    await t
      .encargado('post', '/simulacion/lectura-entrada', { placa: 'DEM-1234' })
      .expect(409);
    const otra = await t.leerPlaca('???');
    await t
      .encargado('patch', `/entrada/${otra.id_estancia}/placa`, {
        placa: 'DEM-1234',
      })
      .expect(409);
    const [{ estado }] = await t.db.query(
      'SELECT estado FROM estancia WHERE id_estancia = $1',
      [otra.id_estancia],
    );
    expect(estado).toBe('EN_ESPERA');
  });

  it('E11 releer la placa de una solicitud sin puesto la reemplaza', async () => {
    const vieja = await t.ingresarConQr('DEM-1234');
    const nueva = await t.leerPlaca('DEM-1234');

    expect(nueva.id_estancia).not.toBe(vieja.id);
    const [{ estado }] = await t.db.query(
      'SELECT estado FROM estancia WHERE id_estancia = $1',
      [vieja.id],
    );
    expect(estado).toBe('CANCELADA');
    await t.conductor('get', '/conductor/estancia', vieja.token).expect(401);
  });

  it('E12 sin puestos disponibles la solicitud se cierra en la entrada (RF-06)', async () => {
    await t.db.query(`UPDATE puesto SET estado = 'OCUPADO'`);

    const estancia = await t.leerPlaca('DEM-1234');

    expect(estancia).toMatchObject({
      estado: 'CANCELADA',
      motivo_cierre: 'PARQUEADERO_LLENO',
    });
    await t
      .encargado('post', `/entrada/${estancia.id_estancia}/qr`)
      .expect(409);
  });

  it('E13 solo el encargado opera la entrada y la simulación (RNF-03)', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const rutas: Array<['get' | 'post' | 'patch', string]> = [
      ['post', '/simulacion/lectura-entrada'],
      ['get', '/entrada/en-espera'],
      ['post', `/entrada/${id}/qr`],
      ['post', `/entrada/${id}/placa-incorrecta`],
      ['patch', `/entrada/${id}/placa`],
      ['patch', `/entrada/${id}/provisional`],
    ];
    for (const [metodo, ruta] of rutas) {
      await t.http()[metodo](ruta).expect(401);
      await t.encargado(metodo, ruta, {}, 'falso').expect(401);
      await t.encargado(metodo, ruta, {}, 'mensual').expect(403);
    }
  });

  it('E14 rechaza datos inválidos y estancias inexistentes', async () => {
    const { id_estancia } = await t.leerPlaca('???');
    await t
      .encargado('patch', `/entrada/${id_estancia}/placa`, {
        placa: 'no-es-placa',
      })
      .expect(400);
    await t
      .encargado('patch', `/entrada/${id_estancia}/provisional`, {})
      .expect(400);
    await t.encargado('post', '/simulacion/lectura-entrada', {}).expect(400);
    await t
      .encargado('post', '/entrada/33333333-3333-4333-8333-333333333333/qr')
      .expect(404);
  });

  it('E15 si Identidad no responde, el encargado recibe 503 y el conductor sigue', async () => {
    const { token } = await t.ingresarConQr('DEM-1234');
    t.identidadCaida = true;
    try {
      await t.encargado('get', '/entrada/en-espera').expect(503);
      await t.conductor('get', '/conductor/estancia', token).expect(200);
    } finally {
      t.identidadCaida = false;
    }
  });

  it('E16 responde JSON aunque el cliente pida otro formato', async () => {
    const { body } = await t
      .encargado('post', '/simulacion/lectura-entrada', { placa: 'DEM-1234' })
      .set('Accept', 'application/xml')
      .expect(201);
    expect(body.placa).toBe('DEM-1234');
  });

  it('E17 rechaza un cuerpo desmedido sin registrar nada', async () => {
    await t
      .encargado('post', '/simulacion/lectura-entrada', {
        placa: 'DEM-1234',
        relleno: 'x'.repeat(200_000),
      })
      .expect(413);
    expect(await t.db.query('SELECT * FROM estancia')).toHaveLength(0);
  });

  it('E18 ignora los espacios de no separación alrededor de la placa', async () => {
    expect((await t.leerPlaca('DEM-1234\u00a0')).placa).toBe('DEM-1234');
  });
});
