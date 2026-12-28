import { AppDePruebas } from './app-de-pruebas';

/** Bytes that start like a JPEG, in base64. */
const jpeg = (texto: string, tamano = 0) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.from(texto),
    Buffer.alloc(tamano),
  ]).toString('base64');
const ENTRADA = jpeg('entrada');
const SALIDA = jpeg('salida');

describe('Imágenes de las cámaras (RF-02, RF-11)', () => {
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

  const leer = (placa: string, imagen?: string) =>
    t.encargado('post', '/simulacion/lectura-entrada', { placa, imagen });
  const imagenes = async (id: string) =>
    (
      await t
        .encargado('get', `/encargado/estancias/${id}/imagenes`)
        .expect(200)
    ).body;
  const guardadas = () => t.db.query('SELECT * FROM imagen_estancia');
  const enviarSalida = (id: string, imagen: string) =>
    t.encargado('post', '/simulacion/imagen-salida', {
      id_estancia: id,
      imagen,
    });
  const salirManual = (id: string) =>
    t.encargado('post', `/encargado/estancias/${id}/salida`, {
      motivo: 'Vehículo sin placa',
      qr_verificado: true,
      imagen_verificada: true,
      descripcion_verificada: true,
    });
  /** Assigns a spot, lets the vehicle in and confirms the spot. */
  const estacionar = async (id: string) => {
    const { body } = await t
      .encargado('post', `/entrada/${id}/destino`, { id_zona: bloqueB })
      .expect(200);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', { id_estancia: id })
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${id}/ocupacion`, {
        codigo_puesto: body.puesto.codigo,
      })
      .expect(200);
  };
  const cobrar = async (id: string) => {
    const { body } = await t
      .encargado('post', `/encargado/estancias/${id}/liquidacion`)
      .expect(200);
    await t
      .encargado('post', `/encargado/estancias/${id}/pagos`, {
        monto: body.pendiente,
        metodo: 'EFECTIVO',
      })
      .expect(200);
  };
  /** Vehicle without a plate, parked and paid. */
  const sinPlaca = async (imagen?: string) => {
    const id = (await leer('???', imagen).expect(201)).body.id_estancia;
    await t
      .encargado('patch', `/entrada/${id}/provisional`, {
        descripcion: 'Kia Rio rojo',
      })
      .expect(200);
    await estacionar(id);
    await cobrar(id);
    return id as string;
  };

  it('I01 guarda la imagen de una lectura fallida y sigue ahí al corregir la placa (CP-04)', async () => {
    const { body } = await leer('D?M-12?4', ENTRADA).expect(201);
    expect(body.estado).toBe('EN_ESPERA');
    expect(await imagenes(body.id_estancia)).toEqual({
      entrada: ENTRADA,
      salida: null,
    });
    await t
      .encargado('patch', `/entrada/${body.id_estancia}/placa`, {
        placa: 'DEM-1234',
      })
      .expect(200);
    expect((await imagenes(body.id_estancia)).entrada).toBe(ENTRADA);
  });

  it('I02 también está cuando el conductor indica que la placa no es la suya', async () => {
    const { body } = await leer('DEM-1234', ENTRADA).expect(201);
    await t
      .encargado('post', `/entrada/${body.id_estancia}/placa-incorrecta`)
      .expect(200);
    expect((await imagenes(body.id_estancia)).entrada).toBe(ENTRADA);
  });

  it('I03 una lectura de solo texto no tiene imágenes', async () => {
    const { body } = await leer('DEM-1234').expect(201);
    expect(await imagenes(body.id_estancia)).toEqual({
      entrada: null,
      salida: null,
    });
  });

  it('I04 rechaza lo que no es una imagen JPEG o es muy grande, sin registrar nada', async () => {
    for (const imagen of [
      '',
      'no es base64!',
      Buffer.from('<svg onload=alert(1)>').toString('base64'),
      jpeg('grande', 68_000),
    ]) {
      await leer('DEM-1234', imagen).expect(400);
    }
    expect(await t.db.query('SELECT * FROM estancia')).toHaveLength(0);
    await leer('DEM-1234', jpeg('justa', 66_000)).expect(201);
  });

  it('I05 solo el encargado ve las imágenes', async () => {
    const { id, token } = await t.ingresarConQr('DEM-1234');
    const ruta = `/encargado/estancias/${id}/imagenes`;
    await t.http().get(ruta).expect(401);
    await t.conductor('get', ruta, token).expect(401);
    await t
      .conductor('post', '/simulacion/imagen-salida', token, {
        id_estancia: id,
        imagen: SALIDA,
      })
      .expect(401);
    await t
      .encargado(
        'get',
        '/encargado/estancias/3f0e5a52-6f0e-4b58-9d4e-0d3f3b7f0a11/imagenes',
      )
      .expect(404);
  });

  it('I06 el vehículo sin placa sale solo con su imagen de salida para comparar (RF-11)', async () => {
    const id = await sinPlaca(ENTRADA);
    const { body } = await salirManual(id).expect(409);
    expect(body.codigo).toBe('COMPROBACIONES_INCOMPLETAS');

    await enviarSalida(id, jpeg('movida')).expect(200);
    await enviarSalida(id, SALIDA).expect(200);
    expect(await imagenes(id)).toEqual({ entrada: ENTRADA, salida: SALIDA });
    const registro = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'IMAGEN_SALIDA'`,
    );
    expect(registro).toHaveLength(2);
    expect(registro[0]).toMatchObject({ origen: 'SIMULADO', id_afectado: id });
    await salirManual(id).expect(200);
  });

  it('I07 sin imagen de ingreso, la salida manual sigue como antes', async () => {
    await salirManual(await sinPlaca()).expect(200);
  });

  it('I08 la lectura de salida rechazada deja su imagen; al salir se borran las dos', async () => {
    const { body } = await leer('DEM-1234', ENTRADA).expect(201);
    const id = body.id_estancia;
    await estacionar(id);
    const salir = () =>
      t.encargado('post', '/simulacion/lectura-salida', {
        placa: 'DEM-1234',
        imagen: SALIDA,
      });
    await salir().expect(409);
    expect(await imagenes(id)).toEqual({ entrada: ENTRADA, salida: SALIDA });
    await cobrar(id);
    await salir().expect(200);
    expect(await guardadas()).toHaveLength(0);
    await enviarSalida(id, SALIDA).expect(409);
    expect(await guardadas()).toHaveLength(0);
  });

  it('I09 una solicitud cancelada no deja imágenes', async () => {
    const { body: primera } = await leer('DEM-1234', ENTRADA).expect(201);
    const { body: segunda } = await leer('DEM-1234', SALIDA).expect(201);
    expect(segunda.id_estancia).not.toBe(primera.id_estancia);
    expect(await guardadas()).toEqual([
      expect.objectContaining({ id_estancia: segunda.id_estancia }),
    ]);
  });
});
