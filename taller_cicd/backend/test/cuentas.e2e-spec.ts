import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { CLAVE, levantar, sembrarEncargado } from './entorno';

describe('Cuentas: encargados (RF-24) y conductores mensuales (RF-13)', () => {
  let app: INestApplication;
  let db: DataSource;
  let correos: Map<string, string>;
  let jefe: { id: string; token: string };
  let sufijo: string;

  // One application per test: the limits per address start from zero.
  beforeEach(async () => {
    ({ app, db, correos } = await levantar());
    sufijo = randomUUID().slice(0, 8);
    jefe = await sembrarEncargado(app, db, `jefe_${sufijo}`);
  });
  afterEach(async () => { await app.close(); });

  const http = () => request(app.getHttpServer());
  const datos = (nombre = 'nuevo') => ({
    nombres: 'Luis', apellidos: 'Vera',
    username: `${nombre}_${sufijo}`, correo: `${nombre}_${sufijo}@example.test`,
  });
  const conductor = () => ({ ...datos('cond'), identificacion: `FIC-${sufijo}` });
  const crear = (cuerpo: object, tipo = 'encargados', token = jefe.token) =>
    http().post(`/cuentas/${tipo}`).set('Authorization', `Bearer ${token}`).send(cuerpo);
  const entrar = (username: string, password = CLAVE) =>
    http().post('/auth/login').send({ username, password });
  const verificar = (username: string, codigo: string, password = CLAVE) =>
    http().post('/auth/verificar').send({ username, codigo, password });
  const cambiar = (id: string, habilitada: unknown, token = jefe.token) =>
    http().patch(`/cuentas/${id}/estado`).set('Authorization', `Bearer ${token}`).send({ habilitada });
  const listar = async (username: string) => {
    const { body } = await http().get('/auth/admin/usuarios')
      .set('Authorization', `Bearer ${jefe.token}`).expect(200);
    return body.find((c: { username: string }) => c.username === username);
  };
  const activado = async (nombre: string, tipo = 'encargados') => {
    const cuenta = tipo === 'conductores' ? conductor() : datos(nombre);
    const { body } = await crear(cuenta, tipo).expect(201);
    await verificar(cuenta.username, correos.get(cuenta.correo)!).expect(201);
    const sesion = await entrar(cuenta.username).expect(201);
    return { ...cuenta, id: body.id_usuario as string, token: sesion.body.access_token as string };
  };

  it('C01 una cuenta de encargado no opera hasta definir su contraseña (CP-16)', async () => {
    const cuenta = datos();
    const { body } = await crear(cuenta).expect(201);
    expect(body).toMatchObject({ username: cuenta.username, estado: 'PENDIENTE', correo_enviado: true });
    expect(await listar(cuenta.username)).toMatchObject({ estado: 'PENDIENTE', roles: ['ADMINISTRADOR'] });
    await entrar(cuenta.username).expect(401);

    await verificar(cuenta.username, correos.get(cuenta.correo)!).expect(201);
    expect(await listar(cuenta.username)).toMatchObject({ estado: 'HABILITADA' });
    const { body: sesion } = await entrar(cuenta.username).expect(201);
    await http().get('/auth/admin/usuarios')
      .set('Authorization', `Bearer ${sesion.access_token}`).expect(200);
  });

  it('C02 una cuenta deshabilitada no inicia sesión y su sesión abierta deja de servir (CP-16)', async () => {
    const otro = await activado('otro');
    await cambiar(otro.id, false).expect(200);
    expect(await listar(otro.username)).toMatchObject({ estado: 'DESHABILITADA' });
    await entrar(otro.username).expect(401);
    await http().get('/auth/perfil').set('Authorization', `Bearer ${otro.token}`).expect(401);

    await cambiar(otro.id, true).expect(200);
    await entrar(otro.username).expect(201);
  });

  it('C03 sin sesión o sin ser encargado no se crean ni cambian cuentas (CP-16, RNF-03)', async () => {
    const chofer = await activado('cond', 'conductores');
    for (const tipo of ['encargados', 'conductores']) {
      await http().post(`/cuentas/${tipo}`).send(datos('intruso')).expect(401);
      await crear({ ...conductor(), username: `intruso_${sufijo}` }, tipo, chofer.token).expect(403);
    }
    await http().patch(`/cuentas/${jefe.id}/estado`).send({ habilitada: false }).expect(401);
    await cambiar(jefe.id, false, chofer.token).expect(403);
    await http().get('/cuentas/auditoria').expect(401);
    await http().get('/cuentas/auditoria').set('Authorization', `Bearer ${chofer.token}`).expect(403);
    await http().post('/auth/registro').send({ ...datos('intruso'), password: CLAVE }).expect(404);
    expect(await listar(`intruso_${sufijo}`)).toBeUndefined();
  });

  it('C04 nadie deshabilita su propia cuenta', async () => {
    await cambiar(jefe.id, false).expect(409);
    await http().get('/auth/perfil').set('Authorization', `Bearer ${jefe.token}`).expect(200);
  });

  it('C05 dos encargados que se deshabilitan a la vez no dejan el sistema sin ninguno', async () => {
    const otro = await activado('otro');
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const estados = (await Promise.all([
        cambiar(otro.id, false),
        cambiar(jefe.id, false, otro.token),
      ])).map((r) => r.status).sort((a, b) => a - b);
      expect(estados).toEqual([200, 401]);
      const activas = await db.query(
        'SELECT id_usuario FROM usuario WHERE estado AND id_usuario = ANY($1)', [[jefe.id, otro.id]]);
      expect(activas).toHaveLength(1);
      await db.query('UPDATE usuario SET estado = TRUE WHERE id_usuario = ANY($1)', [[jefe.id, otro.id]]);
    }
  });

  it('C06 registra quién creó, activó, deshabilitó y habilitó cada cuenta (RNF-09)', async () => {
    const otro = await activado('otro');
    await cambiar(otro.id, false).expect(200);
    await cambiar(otro.id, false).expect(200); // no change, no record
    await cambiar(otro.id, true).expect(200);
    const { body } = await http().get('/cuentas/auditoria')
      .set('Authorization', `Bearer ${jefe.token}`).expect(200);
    const suyas = body.filter((r: { cuenta: string }) => r.cuenta === otro.username);
    expect(suyas.map((r: { accion: string; autor: string }) => [r.accion, r.autor])).toEqual([
      ['CUENTA_HABILITADA', `jefe_${sufijo}`],
      ['CUENTA_DESHABILITADA', `jefe_${sufijo}`],
      ['CUENTA_ACTIVADA', otro.username],
      ['CUENTA_CREADA', `jefe_${sufijo}`],
    ]);
    expect(Date.now() - new Date(suyas[0].fecha_hora).getTime()).toBeLessThan(60_000);
  });

  it('C07 el encargado registra un conductor mensual y consulta sus datos (RF-13, CP-07)', async () => {
    const cuenta = { ...conductor(), telefono: '0990000000' };
    await crear(cuenta, 'conductores').expect(201);
    expect(await listar(cuenta.username)).toMatchObject({
      nombres: 'Luis', apellidos: 'Vera', correo: cuenta.correo, telefono: '0990000000',
      identificacion: `FIC-${sufijo}`, correo_verificado: false, estado: 'PENDIENTE', roles: ['LECTOR'],
    });
  });

  it('C08 solo el código correcto y vigente verifica la cuenta (CP-12, RNF-10)', async () => {
    const cuenta = conductor();
    const { body } = await crear(cuenta, 'conductores').expect(201);
    const codigo = correos.get(cuenta.correo)!;
    await verificar(cuenta.username, codigo === '999999' ? '999998' : '999999').expect(400);
    await db.query(
      `UPDATE verificacion_usuario SET vence_en = now() - interval '1 second' WHERE id_usuario = $1`,
      [body.id_usuario]);
    await verificar(cuenta.username, codigo).expect(400);
    await entrar(cuenta.username).expect(401);

    await http().post('/auth/reenviar').send({ username: cuenta.username }).expect(201);
    const nuevo = correos.get(cuenta.correo)!;
    await verificar(cuenta.username, nuevo).expect(201);
    await entrar(cuenta.username).expect(201);
    // Used: it neither verifies again nor changes the password.
    await verificar(cuenta.username, nuevo, 'OtraClave2026!').expect(400);
    await entrar(cuenta.username, 'OtraClave2026!').expect(401);
  });

  it('C09 una cuenta deshabilitada antes de activarse no se activa con su código', async () => {
    const cuenta = datos();
    const { body } = await crear(cuenta).expect(201);
    await cambiar(body.id_usuario, false).expect(200);
    await verificar(cuenta.username, correos.get(cuenta.correo)!).expect(400);
    correos.clear();
    await http().post('/auth/reenviar').send({ username: cuenta.username }).expect(201);
    expect(correos.size).toBe(0);
  });

  it('C10 rechaza datos repetidos o incompletos y cuentas que no son de encargado', async () => {
    const cuenta = datos();
    await crear(cuenta).expect(201);
    await crear(cuenta).expect(409);
    await crear({ ...datos('sin'), correo: 'no-es-correo' }).expect(400);
    await crear({ ...datos('sin'), nombres: '   ' }).expect(400);
    await verificar(cuenta.username, correos.get(cuenta.correo)!, 'corta').expect(400);
    await cambiar(randomUUID(), false).expect(404);
    await cambiar('no-es-uuid', false).expect(400);
    await cambiar(jefe.id, 'no').expect(400);
    await crear(datos('cond'), 'conductores').expect(400); // RF-13: with identification
    const chofer = await crear(conductor(), 'conductores').expect(201);
    await cambiar(chofer.body.id_usuario, false).expect(404);
  });

  it('C11 pedir códigos nuevos no da intentos sin fin para adivinar uno', async () => {
    const cuenta = datos();
    const { body } = await crear(cuenta).expect(201);
    await db.query(
      `INSERT INTO verificacion_usuario (id_usuario, codigo_hash, vence_en, usado)
       SELECT $1, repeat('0', 64), now(), TRUE FROM generate_series(1, 4)`, [body.id_usuario]);
    correos.clear();
    const { body: respuesta } = await http().post('/auth/reenviar')
      .send({ username: cuenta.username }).expect(201);
    expect(correos.size).toBe(0);
    expect(respuesta.mensaje).toBe('Si la cuenta está pendiente, se procesará el reenvío.');

    await db.query(
      `UPDATE verificacion_usuario SET fecha_creacion = now() - interval '61 minutes'
       WHERE id_usuario = $1`, [body.id_usuario]);
    await http().post('/auth/reenviar').send({ username: cuenta.username }).expect(201);
    await verificar(cuenta.username, correos.get(cuenta.correo)!).expect(201);
  });

  it('C12 reenviar y verificar a la vez no se bloquean entre sí', async () => {
    const cuentas = [];
    for (let i = 0; i < 3; i++) {
      const cuenta = datos(`par${i}`);
      await crear(cuenta).expect(201);
      cuentas.push(cuenta);
    }
    const respuestas = await Promise.all(cuentas.flatMap((c) => [
      verificar(c.username, '000000'),
      http().post('/auth/reenviar').send({ username: c.username }),
      verificar(c.username, '000001'),
    ]));
    expect(respuestas.map((r) => r.status).filter((estado) => estado >= 500)).toEqual([]);
  });
});
