import { randomUUID } from 'node:crypto';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { AppDePruebas } from './app-de-pruebas';

/**
 * Parqueo with the Mapas microservice (MAPAS_URL): the nearest order and the
 * plan come from GET /plano of Mapas, the states of the spots stay in Parqueo.
 * Mapas is replaced by a stand-in with the same response. Its ids are its own,
 * as in the real Mapas: zones match by name and spots by code.
 */
describe('Parqueo consulta a Mapas (contrato entre microservicios)', () => {
  let t: AppDePruebas;
  let mapas: Server;
  let disponible = true;
  let zonasParqueo: { id_zona: string; nombre: string }[];
  let plano: {
    zonas: object[];
    puestos: object[];
    cercania: Record<string, string[]>;
  };

  beforeAll(async () => {
    mapas = createServer((req, res) => {
      if (!disponible || req.url !== '/plano') {
        res.writeHead(disponible ? 404 : 500).end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(plano));
    });
    await new Promise<void>((listo) =>
      mapas.listen(0, '127.0.0.1', () => listo()),
    );
    process.env.MAPAS_URL = `http://127.0.0.1:${(mapas.address() as AddressInfo).port}`;

    t = await AppDePruebas.crear();
    zonasParqueo = await t.db.query('SELECT id_zona, nombre FROM zona');
    const codigos: { codigo: string; zona: string }[] = await t.db.query(
      `SELECT p.codigo, z.nombre AS zona FROM puesto p JOIN zona z USING (id_zona)`,
    );
    const idMapas = Object.fromEntries(
      zonasParqueo.map((z) => [z.nombre, randomUUID()]),
    );
    plano = {
      zonas: zonasParqueo.map((z) => ({
        id_zona: idMapas[z.nombre],
        nombre: z.nombre,
        es_destino: z.nombre.startsWith('Bloque'),
        coord_x: 1,
        coord_y: 2,
      })),
      puestos: codigos.map((p) => ({
        ...p,
        coord_x: p.codigo === 'A-01' ? 99.5 : 1,
        coord_y: 2,
      })),
      // An order Parqueo's own copy does not have: proves it asks Mapas.
      cercania: { [idMapas['Bloque A']]: ['C-06', 'C-05', 'A-01'] },
    };
  }, 30000);

  beforeEach(async () => {
    disponible = true;
    await t.limpiar();
  });

  afterAll(async () => {
    delete process.env.MAPAS_URL;
    await t?.cerrar();
    mapas?.close();
  });

  const bloque = (nombre: string) =>
    zonasParqueo.find((z) => z.nombre === nombre)!.id_zona;

  it('MZ01 el puesto asignado sigue el orden de cercanía que da Mapas', async () => {
    const { token } = await t.ingresarConQr('MAP-1001');
    const { body } = await t
      .conductor('post', '/conductor/destino', token, {
        id_zona: bloque('Bloque A'),
      })
      .expect(200);
    expect(body.puesto.codigo).toBe('C-06');
  });

  it('MZ02 si el primero está ocupado, toma el siguiente de la lista de Mapas', async () => {
    await t.db.query(
      `UPDATE puesto SET estado = 'OCUPADO' WHERE codigo = 'C-06'`,
    );
    const { token } = await t.ingresarConQr('MAP-1002');
    const { body } = await t
      .conductor('post', '/conductor/destino', token, {
        id_zona: bloque('Bloque A'),
      })
      .expect(200);
    expect(body.puesto.codigo).toBe('C-05');
  });

  it('MZ03 /mapa: la geometría viene de Mapas; ids y estados, de Parqueo', async () => {
    await t.db.query(
      `UPDATE puesto SET estado = 'OCUPADO' WHERE codigo = 'A-01'`,
    );
    const [propio] = await t.db.query(
      `SELECT id_puesto FROM puesto WHERE codigo = 'A-01'`,
    );
    const { body } = await t.http().get('/mapa').expect(200);
    const a01 = body.puestos.find(
      (p: { codigo: string }) => p.codigo === 'A-01',
    );
    expect(a01).toMatchObject({
      id_puesto: propio.id_puesto,
      coord_x: 99.5,
      estado: 'OCUPADO',
    });
    expect(
      body.zonas.map((z: { id_zona: string }) => z.id_zona).sort(),
    ).toEqual(zonasParqueo.map((z) => z.id_zona).sort());
    expect(body.resumen).toEqual({ DISPONIBLE: 17, EN_RESERVA: 0, OCUPADO: 1 });
  });

  it('MZ04 un destino sin orden de cercanía en Mapas se rechaza', async () => {
    const { token } = await t.ingresarConQr('MAP-1004');
    await t
      .conductor('post', '/conductor/destino', token, {
        id_zona: bloque('Bloque B'),
      })
      .expect(400);
  });

  it('MZ05 si Mapas no responde: 503 y la solicitud sigue esperando, sin puesto', async () => {
    const { id, token } = await t.ingresarConQr('MAP-1005');
    disponible = false;
    const { body } = await t
      .conductor('post', '/conductor/destino', token, {
        id_zona: bloque('Bloque A'),
      })
      .expect(503);
    expect(body.message).toBe('Mapas no disponible');
    const [estancia] = await t.db.query(
      'SELECT estado, id_puesto_asignado FROM estancia WHERE id_estancia = $1',
      [id],
    );
    expect(estancia).toEqual({
      estado: 'SOLICITADA',
      id_puesto_asignado: null,
    });
    await t.http().get('/mapa').expect(503);
  });
});
