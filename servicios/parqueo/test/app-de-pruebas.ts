import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { recrearBaseDePruebas } from './base-de-pruebas';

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

/** Stand-in for Identidad: same contract as the routes Parqueo calls. */
function crearIdentidad(): Promise<Server> {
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

export class AppDePruebas {
  app: INestApplication;
  db: DataSource;
  identidad: Server;

  static async crear(): Promise<AppDePruebas> {
    const entorno = new AppDePruebas();
    await recrearBaseDePruebas();
    entorno.identidad = await crearIdentidad();
    const { port } = entorno.identidad.address() as AddressInfo;
    process.env.IDENTIDAD_URL = `http://127.0.0.1:${port}`;
    process.env.ROL_ENCARGADO = 'ENCARGADO';
    const { AppModule } = await import('../src/app.module');
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    entorno.app = modulo.createNestApplication();
    await entorno.app.init();
    entorno.db = entorno.app.get(DataSource);
    return entorno;
  }

  async cerrar() {
    await this.app?.close();
    this.identidad?.close();
  }

  async limpiar() {
    await this.db.query(
      'TRUNCATE mensualidad, pago, incidencia, confirmacion_ocupacion, ubicacion_temporal, registro_auditoria, sesion_qr, estancia, vehiculo',
    );
    await this.db.query(`UPDATE puesto SET estado = 'DISPONIBLE'`);
  }

  /**
   * Opens every pooled connection. Otherwise the first request of a race wins
   * just because the others are still connecting, and the test proves nothing.
   */
  async abrirConexiones() {
    await Promise.all(
      Array.from({ length: 10 }, () => this.db.query('SELECT pg_sleep(0.1)')),
    );
  }

  http() {
    return request(this.app.getHttpServer());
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
