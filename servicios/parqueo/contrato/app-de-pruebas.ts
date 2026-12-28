import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { Pool } from 'pg';
import request from 'supertest';
import { CONEXION, recrearBaseDePruebas } from './base-de-pruebas';
import { iniciarServicio, Servicio } from './servicio';

export const ID_ENCARGADO = '11111111-1111-4111-8111-111111111111';
export const ID_MENSUAL = '22222222-2222-4222-8222-222222222222';

/** Same fields as GET /auth/admin/usuarios of Identidad. */
const USUARIOS = [
  {
    id_usuario: ID_MENSUAL,
    username: 'mensual01',
    correo_verificado: true,
    nombres: 'Ana',
    apellidos: 'Paz',
  },
  {
    id_usuario: '33333333-3333-4333-8333-333333333333',
    username: 'sinverificar',
    correo_verificado: false,
    nombres: 'Leo',
    apellidos: 'Ruiz',
  },
];

export const esperar = (ms: number) =>
  new Promise<void>((listo) => setTimeout(listo, ms));

/** Stand-in for Identidad: same contract as the routes Parqueo calls. */
function crearIdentidad(caida: () => boolean): Promise<Server> {
  const perfiles: Record<string, object> = {
    'Bearer encargado': {
      id_usuario: ID_ENCARGADO,
      username: 'encargado01',
      roles: ['ENCARGADO'],
    },
    'Bearer mensual': {
      id_usuario: ID_MENSUAL,
      username: 'mensual01',
      roles: ['CONDUCTOR_MENSUAL'],
    },
  };
  const servidor = createServer((req, res) => {
    if (caida()) return void req.socket.destroy();
    const perfil = perfiles[req.headers.authorization ?? ''];
    const cuerpo =
      perfil &&
      { '/auth/perfil': perfil, '/auth/admin/usuarios': USUARIOS }[
        req.url ?? ''
      ];
    res.writeHead(cuerpo ? 200 : 401, { 'content-type': 'application/json' });
    res.end(JSON.stringify(cuerpo ?? { statusCode: 401 }));
  });
  return new Promise((listo) =>
    servidor.listen(0, '127.0.0.1', () => listo(servidor)),
  );
}

/** Parqueo running as its own process, with its database and its neighbours. */
export class AppDePruebas {
  private readonly pool = new Pool({ ...CONEXION, max: 10 });
  private servicio: Servicio;
  private identidad: Server;
  /** While true, Identidad drops every connection. */
  identidadCaida = false;

  readonly db = {
    query: async (sql: string, valores?: unknown[]): Promise<any[]> =>
      (await this.pool.query(sql, valores)).rows,
  };

  static async crear(entorno: Record<string, string> = {}) {
    const app = new AppDePruebas();
    await recrearBaseDePruebas();
    app.identidad = await crearIdentidad(() => app.identidadCaida);
    const { port } = app.identidad.address() as AddressInfo;
    app.servicio = await iniciarServicio({
      IDENTIDAD_URL: `http://127.0.0.1:${port}`,
      ROL_ENCARGADO: 'ENCARGADO',
      MAPAS_URL: '',
      TEMPORIZADOR_MS: '400',
      ...entorno,
    });
    return app;
  }

  async cerrar() {
    await this.servicio?.detener();
    await this.pool.end();
    this.identidad?.close();
  }

  async limpiar() {
    await this.db.query(
      'TRUNCATE mensualidad, pago, incidencia, confirmacion_ocupacion, ubicacion_temporal, registro_auditoria, sesion_qr, imagen_estancia, estancia, vehiculo',
    );
    await this.db.query(`UPDATE puesto SET estado = 'DISPONIBLE'`);
  }

  /**
   * Uses every connection of the service once. Otherwise the first request of a
   * race wins just because the others are still connecting.
   */
  async abrirConexiones() {
    await Promise.all(
      Array.from({ length: 20 }, () => this.http().get('/mapa').expect(200)),
    );
  }

  /**
   * Waits for one whole run of the timers of the service (RN-05, RF-17). An
   * expired request without a spot is the witness: the run that starts after it
   * exists cancels it. It leaves nothing behind.
   */
  async esperarTemporizador() {
    const [{ id_vehiculo }] = await this.db.query(
      `INSERT INTO vehiculo (placa) VALUES ('TESTIGO') RETURNING id_vehiculo`,
    );
    const [{ id_estancia }] = await this.db.query(
      `INSERT INTO estancia (id_vehiculo, placa_leida, estado, fecha_limite_confirmacion)
       VALUES ($1, 'TESTIGO', 'SOLICITADA', now() - interval '1 second')
       RETURNING id_estancia`,
      [id_vehiculo],
    );
    const pendiente = async () =>
      (
        await this.db.query(
          `SELECT 1 FROM estancia WHERE id_estancia = $1 AND estado = 'SOLICITADA'`,
          [id_estancia],
        )
      ).length > 0;
    const limite = Date.now() + 10_000;
    while (await pendiente()) {
      if (Date.now() > limite) throw new Error('El temporizador no corrió');
      await esperar(20);
    }
    await esperar(50);
    await this.db.query(
      'DELETE FROM registro_auditoria WHERE id_afectado = $1',
      [id_estancia],
    );
    await this.db.query('DELETE FROM estancia WHERE id_estancia = $1', [
      id_estancia,
    ]);
    await this.db.query('DELETE FROM vehiculo WHERE id_vehiculo = $1', [
      id_vehiculo,
    ]);
  }

  http() {
    return request(this.servicio.url);
  }

  encargado(
    metodo: 'get' | 'post' | 'patch',
    ruta: string,
    cuerpo?: object,
    token = 'encargado',
  ) {
    return this.http()
      [metodo](ruta)
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);
  }

  conductor(
    metodo: 'get' | 'post',
    ruta: string,
    token: string,
    cuerpo?: object,
  ) {
    return this.http()
      [metodo](ruta)
      .set('Authorization', `Bearer ${token}`)
      .send(cuerpo);
  }

  async leerPlaca(placa: string) {
    const { body } = await this.encargado(
      'post',
      '/simulacion/lectura-entrada',
      {
        placa,
      },
    ).expect(201);
    return body;
  }

  /** Reads the plate, issues the QR and scans it; returns the driver token. */
  async ingresarConQr(placa: string) {
    const estancia = await this.leerPlaca(placa);
    const { body } = await this.encargado(
      'post',
      `/entrada/${estancia.id_estancia}/qr`,
    ).expect(201);
    await this.conductor('post', '/conductor/sesion', body.token).expect(200);
    return { id: estancia.id_estancia as string, token: body.token as string };
  }
}
