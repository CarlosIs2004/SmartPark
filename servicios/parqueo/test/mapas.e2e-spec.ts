import { randomUUID } from 'node:crypto';
import { createServer, Server, ServerResponse } from 'node:http';
import { AddressInfo } from 'node:net';
import type { ConfigService } from '@nestjs/config';
import type { MapasCliente } from '../src/mapa/mapas.cliente';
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

  it('MZ05 si Mapas deja de responder, sigue asignando con la última copia', async () => {
    const antes = await t.http().get('/mapa').expect(200);
    const { token } = await t.ingresarConQr('MAP-1005');
    disponible = false;
    const { body } = await t
      .conductor('post', '/conductor/destino', token, {
        id_zona: bloque('Bloque A'),
      })
      .expect(200);
    expect(body.puesto.codigo).toBe('C-06');
    const despues = await t.http().get('/mapa').expect(200);
    expect(despues.body.zonas).toEqual(antes.body.zonas);
    expect(despues.body.resumen.EN_RESERVA).toBe(1);
  });
});

describe('Parqueo arranca sin Mapas', () => {
  let t: AppDePruebas;

  beforeAll(async () => {
    process.env.MAPAS_URL = 'http://127.0.0.1:1'; // nothing listens there
    t = await AppDePruebas.crear();
    await t.limpiar();
  }, 30000);

  afterAll(async () => {
    delete process.env.MAPAS_URL;
    await t?.cerrar();
  });

  it('MZ06 sin ninguna copia: 503 y la solicitud sigue esperando, sin puesto', async () => {
    const [{ id_zona }] = await t.db.query(
      `SELECT id_zona FROM zona WHERE nombre = 'Bloque A'`,
    );
    const { id, token } = await t.ingresarConQr('MAP-1006');
    const { body } = await t
      .conductor('post', '/conductor/destino', token, { id_zona })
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

describe('Copia del plano de Mapas en memoria', () => {
  const planoCon = (nombre: string) => ({
    zonas: [{ id_zona: '1', nombre, es_destino: true, coord_x: 1, coord_y: 1 }],
    puestos: [],
    cercania: { '1': ['A-01'] },
  });
  let mapas: Server;
  let responder: (res: ServerResponse) => void;
  let pedidos: number;
  let cliente: MapasCliente;

  const enviar = (cuerpo: object) => (res: ServerResponse) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(cuerpo));
  };
  const nombre = async () => (await cliente.plano()).zonas[0].nombre;
  /** Moves the clock of the client without waiting. */
  const avanzar = (ms: number) => {
    const ahora = Date.now() + ms;
    jest.spyOn(Date, 'now').mockReturnValue(ahora);
  };
  const hasta = async (condicion: () => Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await condicion()); i++) {
      await new Promise((listo) => setTimeout(listo, 10));
    }
  };

  beforeEach(async () => {
    pedidos = 0;
    responder = enviar(planoCon('Original'));
    mapas = createServer((_, res) => {
      pedidos += 1;
      responder(res);
    });
    await new Promise<void>((listo) =>
      mapas.listen(0, '127.0.0.1', () => listo()),
    );
    const url = `http://127.0.0.1:${(mapas.address() as AddressInfo).port}`;
    const { MapasCliente } = await import('../src/mapa/mapas.cliente');
    cliente = new MapasCliente({ get: () => url } as unknown as ConfigService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mapas.closeAllConnections();
    mapas.close();
  });

  it('MZ07 carga la copia al arrancar y no consulta a Mapas en cada pedido', async () => {
    cliente.onModuleInit();
    expect(await nombre()).toBe('Original');
    await nombre();
    expect(pedidos).toBe(1);
  });

  it('MZ08 con Mapas colgado responde enseguida con la copia', async () => {
    await cliente.plano();
    responder = () => undefined; // accepts the request and never answers
    avanzar(60_000);
    const inicio = performance.now();
    expect(await nombre()).toBe('Original');
    expect(performance.now() - inicio).toBeLessThan(500);
  });

  it('MZ09 renueva la copia cuando Mapas cambia el plano', async () => {
    await cliente.plano();
    responder = enviar(planoCon('Nuevo'));
    avanzar(60_000);
    await hasta(async () => (await nombre()) === 'Nuevo');
    expect(await nombre()).toBe('Nuevo');
  });

  it('MZ10 una respuesta dañada no reemplaza la copia', async () => {
    await cliente.plano();
    responder = enviar({ error: 'sin plano' });
    avanzar(60_000);
    await cliente.plano();
    await hasta(async () => pedidos === 2);
    await new Promise((listo) => setTimeout(listo, 50));
    expect(await nombre()).toBe('Original');
  });
});
