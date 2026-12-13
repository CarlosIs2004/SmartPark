import { ReservasService } from '../src/estancias/reservas.service';
import { AppDePruebas } from './app-de-pruebas';

describe('Asignación y reserva del puesto', () => {
  let t: AppDePruebas;
  let zonas: Record<string, string>;

  beforeAll(async () => {
    t = await AppDePruebas.crear();
    const filas = await t.db.query('SELECT nombre, id_zona FROM zona');
    zonas = Object.fromEntries(
      filas.map((z: { nombre: string; id_zona: string }) => [
        z.nombre,
        z.id_zona,
      ]),
    );
  }, 30000);
  beforeEach(() => t.limpiar());
  afterAll(() => t?.cerrar());

  const elegir = (token: string, zona: string) =>
    t.conductor('post', '/conductor/destino', token, { id_zona: zonas[zona] });
  const estadoPuesto = async (codigo: string) =>
    (
      await t.db.query('SELECT estado FROM puesto WHERE codigo = $1', [codigo])
    )[0].estado;
  const estancia = async (id: string) =>
    (
      await t.db.query('SELECT * FROM estancia WHERE id_estancia = $1', [id])
    )[0];
  const levantarTalanquera = (id: string) =>
    t.encargado('post', '/simulacion/talanquera-entrada', { id_estancia: id });
  const vencer = (id: string) =>
    t.db.query(
      `UPDATE estancia SET fecha_limite_confirmacion = now() - interval '1 second' WHERE id_estancia = $1`,
      [id],
    );

  it('A01 Bloque B asigna B-12, lo deja «En reserva» y da 5 minutos (RF-05, RF-15, CP-01)', async () => {
    const { id, token } = await t.ingresarConQr('DEM-1234');
    const antes = Date.now();

    const { body } = await elegir(token, 'Bloque B').expect(200);

    expect(body).toMatchObject({
      estado: 'SOLICITADA',
      destino: 'Bloque B',
      puesto: { codigo: 'B-12', estado: 'EN_RESERVA' },
    });
    expect(await estadoPuesto('B-12')).toBe('EN_RESERVA');
    const limite =
      (await estancia(id)).fecha_limite_confirmacion.getTime() - antes;
    expect(limite).toBeGreaterThanOrEqual(5 * 60_000);
    expect(limite).toBeLessThan(5 * 60_000 + 5_000);
  });

  it.each([
    ['Bloque A', 'A-01', 'A-02'],
    ['Bloque B', 'B-12', 'B-13'],
    ['Bloque C', 'A-05', 'A-06'],
  ])(
    'A02 %s asigna el más cercano disponible: sin %s toca %s (CP-09)',
    async (zona, primero, segundo) => {
      await t.db.query(
        `UPDATE puesto SET estado = 'OCUPADO' WHERE codigo = $1`,
        [primero],
      );
      const { token } = await t.ingresarConQr('DEM-1234');
      const { body } = await elegir(token, zona).expect(200);
      expect(body.puesto.codigo).toBe(segundo);
    },
  );

  it('A03 dos solicitudes simultáneas por el último puesto: solo una lo obtiene (CP-02, OBJ-03)', async () => {
    const a = await t.ingresarConQr('DEM-1111');
    const b = await t.ingresarConQr('DEM-2222');
    await t.db.query(
      `UPDATE puesto SET estado = 'OCUPADO' WHERE codigo <> 'C-06'`,
    );

    await t.abrirConexiones();
    const respuestas = await Promise.all([
      elegir(a.token, 'Bloque A'),
      elegir(b.token, 'Bloque B'),
    ]);

    expect(respuestas.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    const lleno = respuestas.find((r) => r.status === 409)!;
    expect(lleno.body).toMatchObject({
      codigo: 'PARQUEADERO_LLENO',
      message: 'Parqueadero lleno',
    });
    const perdedor = await estancia(lleno === respuestas[0] ? a.id : b.id);
    expect(perdedor).toMatchObject({
      estado: 'CANCELADA',
      motivo_cierre: 'PARQUEADERO_LLENO',
      id_puesto_asignado: null,
    });
    await levantarTalanquera(perdedor.id_estancia).expect(409);
  });

  it('A04 diez solicitudes simultáneas reciben diez puestos distintos', async () => {
    const conductores = [];
    for (let i = 0; i < 10; i++)
      conductores.push(await t.ingresarConQr(`DEM-100${i}`));

    await t.abrirConexiones();
    const respuestas = await Promise.all(
      conductores.map((c) => elegir(c.token, 'Bloque B')),
    );

    expect(respuestas.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(new Set(respuestas.map((r) => r.body.puesto.codigo)).size).toBe(10);
  });

  it('A05 no permite pedir otro puesto ni repetir la solicitud a la vez (P-02)', async () => {
    const { token } = await t.ingresarConQr('DEM-1234');
    await t.abrirConexiones();
    const respuestas = await Promise.all([
      elegir(token, 'Bloque B'),
      elegir(token, 'Bloque A'),
    ]);

    expect(respuestas.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    const [{ total }] = await t.db.query(
      `SELECT count(*)::int total FROM puesto WHERE estado = 'EN_RESERVA'`,
    );
    expect(total).toBe(1);
  });

  it('A06 rechaza destinos que no son un bloque', async () => {
    const { token } = await t.ingresarConQr('DEM-1234');
    await elegir(token, 'Vestíbulo').expect(400);
    await t
      .conductor('post', '/conductor/destino', token, { id_zona: 'x' })
      .expect(400);
    await t
      .conductor('post', '/conductor/destino', 'falso', {
        id_zona: zonas['Bloque A'],
      })
      .expect(401);
  });

  it('A07 al levantarse la talanquera la estancia queda activa y el puesto sigue «En reserva» (RF-08, CP-13)', async () => {
    const { id, token } = await t.ingresarConQr('DEM-1234');
    await levantarTalanquera(id).expect(409);
    await elegir(token, 'Bloque B').expect(200);
    const antes = Date.now();

    const { body } = await levantarTalanquera(id).expect(200);

    expect(body).toMatchObject({
      estado: 'ACTIVA',
      placa: 'DEM-1234',
      puesto: { codigo: 'B-12', estado: 'EN_RESERVA' },
    });
    expect(
      Math.abs(new Date(body.fecha_hora_ingreso).getTime() - antes),
    ).toBeLessThan(5_000);
    const registros = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'INGRESO_TALANQUERA'`,
    );
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({ origen: 'SIMULADO', id_afectado: id });
    await levantarTalanquera(id).expect(409);
  });

  it('A08 vencida la reserva sin ingreso, se cancela, libera el puesto y avisa al conductor (RN-05)', async () => {
    const vencida = await t.ingresarConQr('DEM-1111');
    await elegir(vencida.token, 'Bloque B').expect(200);
    const vigente = await t.ingresarConQr('DEM-2222');
    await elegir(vigente.token, 'Bloque B').expect(200);
    const activa = await t.ingresarConQr('DEM-3333');
    await elegir(activa.token, 'Bloque B').expect(200);
    await levantarTalanquera(activa.id).expect(200);
    await vencer(vencida.id);
    await vencer(activa.id);

    await t.app.get(ReservasService).cancelarVencidas();

    expect(await estancia(vencida.id)).toMatchObject({
      estado: 'CANCELADA',
      motivo_cierre: 'RESERVA_CANCELADA',
    });
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
    const { body } = await t
      .conductor('get', '/conductor/estancia', vencida.token)
      .expect(401);
    expect(body).toMatchObject({
      codigo: 'RESERVA_CANCELADA',
      message: 'Reserva cancelada',
    });
    expect((await estancia(vigente.id)).estado).toBe('SOLICITADA');
    expect((await estancia(activa.id)).estado).toBe('ACTIVA');
    expect(await estadoPuesto('B-13')).toBe('EN_RESERVA');
  });

  it('A09 la talanquera no se levanta con la reserva vencida aunque el temporizador no haya corrido', async () => {
    const { id, token } = await t.ingresarConQr('DEM-1234');
    await elegir(token, 'Bloque B').expect(200);
    await vencer(id);

    const { body } = await levantarTalanquera(id).expect(409);

    expect(body.message).toBe('Reserva cancelada');
    expect((await estancia(id)).estado).toBe('CANCELADA');
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
  });

  it('A10 con un puesto reservado ya no se puede rechazar la placa ni volver a leerla', async () => {
    const { id, token } = await t.ingresarConQr('DEM-1234');
    await elegir(token, 'Bloque B').expect(200);

    await t.conductor('post', '/conductor/placa-incorrecta', token).expect(409);
    await t
      .encargado('post', '/simulacion/lectura-entrada', { placa: 'DEM-1234' })
      .expect(409);
    expect((await estancia(id)).estado).toBe('SOLICITADA');
  });

  it('A11 la talanquera exige al encargado', async () => {
    await t.http().post('/simulacion/talanquera-entrada').expect(401);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', {}, 'mensual')
      .expect(403);
    await levantarTalanquera('33333333-3333-4333-8333-333333333333').expect(
      404,
    );
  });
});
