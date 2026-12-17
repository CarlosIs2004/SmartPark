import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MailService } from '../src/auth/mail.service';

describe('Lab04: integración + HTTP + PostgreSQL de pruebas', () => {
  let app: INestApplication;
  let db: DataSource;
  let codigoRecibido = '';
  const sufijo = randomUUID().slice(0, 8);
  const username = `lab_${sufijo}`;
  const identificacion = `L04-${sufijo}`;
  const password = 'ClaveSegura2026!';
  const datos = {
    nombres: 'Ana', apellidos: 'Prueba', identificacion,
    correo: 'ana@example.test', username, password,
  };
  let accessToken = '';

  beforeAll(async () => {
    if (process.env.DB_NAME !== 'biblioteca_test') {
      throw new Error('Protección: ejecutar SOLO contra DB_NAME=biblioteca_test');
    }
    // Importación diferida: primero se confirma el nombre de BD de pruebas.
    const { AppModule } = await import('../src/app.module.js');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue({ enviarCodigo: async (_correo: string, codigo: string) => { codigoRecibido = codigo; } })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
  });

  afterAll(async () => { if (app) await app.close(); });

  it('I01 registro crea 3 entidades y prepara un correo', async () => {
    await request(app.getHttpServer()).post('/auth/registro').send(datos).expect(201);
    expect(codigoRecibido).toMatch(/^\d{6}$/);
    const filas: Array<{ id_persona: string; id_usuario: string; id_rol: string }> = await db.query(
      `SELECT p.id_persona, u.id_usuario, ur.id_rol
       FROM persona p JOIN usuario u ON u.id_persona=p.id_persona
       JOIN usuario_rol ur ON ur.id_usuario=u.id_usuario
       WHERE p.identificacion=$1`, [identificacion]);
    expect(filas).toHaveLength(1);
  });

  it('I02 rechaza usuario duplicado (HTTP 409)', async () => {
    await request(app.getHttpServer()).post('/auth/registro').send(datos).expect(409);
  });

  it('I03 fallo interno revierte Persona + Usuario + UsuarioRol', async () => {
    // Trigger TEMPORAL en la BD exclusiva de pruebas para provocar fallo en la tercera inserción.
    await db.query('DROP TRIGGER IF EXISTS lab04_forzar_error ON usuario_rol');
    await db.query('DROP FUNCTION IF EXISTS lab04_fallar_rol()');
    await db.query(`CREATE OR REPLACE FUNCTION lab04_fallar_rol() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'fallo controlado para rollback'; END; $$ LANGUAGE plpgsql`);
    await db.query(`CREATE TRIGGER lab04_forzar_error BEFORE INSERT ON usuario_rol
      FOR EACH ROW EXECUTE FUNCTION lab04_fallar_rol()`);
    const otraId = `ERR-${randomUUID().slice(0, 8)}`;
    try {
      await request(app.getHttpServer()).post('/auth/registro')
        .send({ ...datos, identificacion: otraId, username: `err_${sufijo}` })
        .expect(500);
      const filas: Array<{ total: string }> = await db.query(
        'SELECT COUNT(*) AS total FROM persona WHERE identificacion=$1', [otraId]);
      expect(Number(filas[0].total)).toBe(0);
    } finally {
      await db.query('DROP TRIGGER IF EXISTS lab04_forzar_error ON usuario_rol');
      await db.query('DROP FUNCTION IF EXISTS lab04_fallar_rol()');
    }
  });

  it('I04 login bloqueado si correo no está verificado', async () => {
    await request(app.getHttpServer()).post('/auth/login')
      .send({ username, password }).expect(401);
  });

  it('I05 código incorrecto falla; código correcto activa la cuenta', async () => {
    const falso = codigoRecibido === '999999' ? '999998' : '999999';
    await request(app.getHttpServer()).post('/auth/verificar')
      .send({ username, codigo: falso }).expect(400);
    await request(app.getHttpServer()).post('/auth/verificar')
      .send({ username, codigo: codigoRecibido }).expect(201);
    const filas: Array<{ correo_verificado: boolean }> = await db.query(
      'SELECT correo_verificado FROM usuario WHERE username=$1', [username]);
    expect(filas[0].correo_verificado).toBe(true);
  });

  it('I06 credenciales válidas reciben JWT; inválidas HTTP 401', async () => {
    await request(app.getHttpServer()).post('/auth/login')
      .send({ username, password: 'Incorrecta2026' }).expect(401);
    const res = await request(app.getHttpServer()).post('/auth/login')
      .send({ username, password }).expect(201);
    accessToken = res.body.access_token;
    expect(accessToken.split('.')).toHaveLength(3);
    expect(res.body.token_type).toBe('Bearer');
    expect(res.body.expires_in).toBe('30m');
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1], 'base64url').toString(),
    ) as { iat: number; exp: number };
    expect(payload.exp - payload.iat).toBe(30 * 60);
  });

  it('I07 sin token HTTP 401 y lector sin rol admin HTTP 403', async () => {
    await request(app.getHttpServer()).get('/auth/perfil').expect(401);
    await request(app.getHttpServer()).get('/persona').expect(401);
    await request(app.getHttpServer()).get('/rol').expect(401);
    await request(app.getHttpServer()).get('/auth/perfil')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
    await request(app.getHttpServer()).get('/auth/admin/usuarios')
      .set('Authorization', `Bearer ${accessToken}`).expect(403);
    await request(app.getHttpServer()).get('/persona')
      .set('Authorization', `Bearer ${accessToken}`).expect(403);
    await request(app.getHttpServer()).get('/rol')
      .set('Authorization', `Bearer ${accessToken}`).expect(403);
  });

  it('I08 al asignar ADMINISTRADOR se autoriza sin cambiar la API', async () => {
    await db.query(`INSERT INTO usuario_rol (id_usuario, id_rol)
       SELECT u.id_usuario, r.id_rol FROM usuario u CROSS JOIN rol r
       WHERE u.username=$1 AND r.nombre='ADMINISTRADOR'
       ON CONFLICT (id_usuario, id_rol) DO NOTHING`, [username]);
    await request(app.getHttpServer()).get('/auth/admin/usuarios')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
    await request(app.getHttpServer()).get('/persona')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
    await request(app.getHttpServer()).get('/rol')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
  });

  it('I09 usuario inexistente recibe el mismo 401 que contraseña errónea', async () => {
    const a = await request(app.getHttpServer()).post('/auth/login')
      .send({ username: `nadie_${sufijo}`, password }).expect(401);
    const b = await request(app.getHttpServer()).post('/auth/login')
      .send({ username, password: 'Incorrecta2026' }).expect(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('I10 token manipulado o con firma ajena HTTP 401', async () => {
    const [h, p] = accessToken.split('.');
    await request(app.getHttpServer()).get('/auth/perfil')
      .set('Authorization', `Bearer ${h}.${p}.firmaInvalida`).expect(401);
  });

  it('I11 listado de usuarios no expone password_hash', async () => {
    const res = await request(app.getHttpServer()).get('/auth/admin/usuarios')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password_hash|codigo_hash/);
  });

  it('I12 token firmado con otra clave HTTP 401', async () => {
    // Same claims as the valid token (real, verified user): only the signing key differs,
    // so a 401 here can only come from signature verification.
    const { JwtService } = await import('@nestjs/jwt');
    const { sub } = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString());
    const ajeno = await new JwtService({ secret: 'clave_ajena_solo_pruebas' })
      .signAsync({ sub, username });
    await request(app.getHttpServer()).get('/auth/perfil')
      .set('Authorization', `Bearer ${ajeno}`).expect(401);
  });

  it('I13 perfil no expone password_hash', async () => {
    const res = await request(app.getHttpServer()).get('/auth/perfil')
      .set('Authorization', `Bearer ${accessToken}`).expect(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password_hash|codigo_hash/);
  });

  it('I14 perfil atiende las consultas de otro servicio sin límite por dirección', async () => {
    // Parqueo checks every attendant request here, always from its own address;
    // the panel makes about 100 a minute. 70 in a row must all be answered.
    const estados: number[] = [];
    for (let i = 0; i < 70; i++) {
      const res = await request(app.getHttpServer()).get('/auth/perfil')
        .set('Authorization', `Bearer ${accessToken}`);
      estados.push(res.status);
    }
    expect(estados.filter((estado) => estado !== 200)).toEqual([]);
  });
});
