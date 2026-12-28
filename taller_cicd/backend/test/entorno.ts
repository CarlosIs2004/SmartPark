import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { MailService } from '../src/auth/mail.service';

export const CLAVE = 'ClaveSegura2026!';

/** The application over biblioteca_test, with the last code sent to each address. */
export async function levantar() {
  if (process.env.DB_NAME !== 'biblioteca_test') {
    throw new Error('Protección: ejecutar SOLO contra DB_NAME=biblioteca_test');
  }
  // Imported late: the name of the test database is confirmed first.
  const { AppModule } = await import('../src/app.module.js');
  const correos = new Map<string, string>();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue({
      enviarCodigo: async (destino: string, _username: string, codigo: string) => {
        correos.set(destino, codigo);
      },
    })
    .compile();
  const app: INestApplication = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  await app.init();
  return { app, db: app.get(DataSource), correos };
}

/** First attendant, as the seed data of the installation creates it (RF-24). */
export async function sembrarEncargado(app: INestApplication, db: DataSource, username: string) {
  const [persona] = await db.query(
    `INSERT INTO persona (nombres, apellidos, identificacion, correo)
     VALUES ('Eva', 'Mora', $1, $2) RETURNING id_persona`,
    [username, `${username}@example.test`],
  );
  const [usuario] = await db.query(
    `INSERT INTO usuario (id_persona, username, password_hash, correo_verificado)
     VALUES ($1, $2, $3, TRUE) RETURNING id_usuario`,
    [persona.id_persona, username, await hash(CLAVE, 4)],
  );
  await db.query(
    `INSERT INTO usuario_rol (id_usuario, id_rol)
     SELECT $1, id_rol FROM rol WHERE nombre = 'ADMINISTRADOR'`,
    [usuario.id_usuario],
  );
  const { body } = await request(app.getHttpServer())
    .post('/auth/login').send({ username, password: CLAVE }).expect(201);
  return { id: usuario.id_usuario as string, token: body.access_token as string };
}
