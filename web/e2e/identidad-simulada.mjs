// Stand-in for Identidad with the same routes the web and Parqueo call.
// For local demos and browser tests only: accounts are fixed and in memory.
// node e2e/identidad-simulada.mjs   (PORT, 3000 by default)
import { createServer } from 'node:http';

const CODIGO = '123456';
const cuentas = new Map();
const registro = [];
const agregar = (
  username,
  password,
  rol,
  verificado,
  nombres,
  apellidos,
  correo,
) => {
  const n = String((cuentas.size % 9) + 1);
  const cuenta = {
    id_usuario: `${n.repeat(8)}-1111-4111-8111-${String(cuentas.size + 1).padStart(12, '1')}`,
    username,
    password,
    roles: [rol],
    correo_verificado: verificado,
    habilitada: true,
    nombres,
    apellidos,
    identificacion: `DEMO-${cuentas.size + 1}`,
    correo: correo ?? `${username}@smartpark.test`,
    telefono: null,
  };
  cuentas.set(username, cuenta);
  return cuenta;
};
agregar('encargado01', 'smartpark1', 'ENCARGADO', true, 'Eva', 'Mora');
agregar('mensual01', 'smartpark1', 'CONDUCTOR_MENSUAL', true, 'Ana', 'Paz');
agregar('sinverificar', null, 'CONDUCTOR_MENSUAL', false, 'Leo', 'Ruiz');

const anotar = (accion, autor, cuenta) =>
  registro.unshift({
    id_registro: String(registro.length + 1),
    fecha_hora: new Date().toISOString(),
    accion,
    autor: autor.username,
    cuenta: cuenta.username,
  });
const PROHIBIDO = [403, { statusCode: 403, message: 'Permiso insuficiente' }];
const soloEncargado = (accion) => (cuerpo, quien, id) =>
  quien?.roles.includes('ENCARGADO') ? accion(cuerpo, quien, id) : PROHIBIDO;
const crear = (rol) =>
  soloEncargado((datos, quien) => {
    if (cuentas.has(datos.username))
      return [
        409,
        { statusCode: 409, message: 'Nombre de usuario no disponible' },
      ];
    const cuenta = agregar(
      datos.username,
      null,
      rol,
      false,
      datos.nombres,
      datos.apellidos,
      datos.correo,
    );
    if (datos.identificacion) cuenta.identificacion = datos.identificacion;
    if (datos.telefono) cuenta.telefono = datos.telefono;
    anotar('CUENTA_CREADA', quien, cuenta);
    return [201, { username: cuenta.username, correo_enviado: true }];
  });

const enviar = (res, estado, cuerpo) => {
  res.writeHead(estado, { 'content-type': 'application/json' });
  res.end(JSON.stringify(cuerpo));
};

const deToken = (req) => {
  const cuenta = cuentas.get(
    (req.headers.authorization ?? '').replace('Bearer token-', ''),
  );
  return cuenta?.habilitada && cuenta.correo_verificado ? cuenta : undefined;
};

const rutas = {
  'POST /auth/login': ({ username, password }) => {
    const c = cuentas.get(username);
    if (!c?.habilitada || !c.password || c.password !== password)
      return [401, { statusCode: 401, message: 'Credenciales inválidas' }];
    return [201, { access_token: `token-${username}` }];
  },
  'POST /auth/verificar': ({ username, codigo, password }) => {
    const c = cuentas.get(username);
    if (
      !c?.habilitada ||
      c.correo_verificado ||
      codigo !== CODIGO ||
      !(password?.length >= 10)
    )
      return [
        400,
        { statusCode: 400, message: 'Código inválido, usado o caducado' },
      ];
    c.correo_verificado = true;
    c.password = password;
    anotar('CUENTA_ACTIVADA', c, c);
    return [201, { mensaje: 'Correo verificado; ya puede iniciar sesión' }];
  },
  'POST /auth/reenviar': () => [
    201,
    { mensaje: 'Si la cuenta está pendiente, se procesará el reenvío.' },
  ],
  'GET /auth/perfil': (_, c) =>
    c
      ? [
          200,
          { id_usuario: c.id_usuario, username: c.username, roles: c.roles },
        ]
      : [401, { statusCode: 401, message: 'Unauthorized' }],
  'GET /auth/admin/usuarios': soloEncargado(() => [
    200,
    [...cuentas.values()].map(({ habilitada, ...c }) => ({
      ...c,
      password: undefined,
      estado: !habilitada
        ? 'DESHABILITADA'
        : c.correo_verificado
          ? 'HABILITADA'
          : 'PENDIENTE',
    })),
  ]),
  'POST /cuentas/encargados': crear('ENCARGADO'),
  'POST /cuentas/conductores': crear('CONDUCTOR_MENSUAL'),
  'GET /cuentas/auditoria': soloEncargado(() => [200, registro]),
  'PATCH /cuentas/:id/estado': soloEncargado(({ habilitada }, quien, id) => {
    const cuenta = [...cuentas.values()].find((c) => c.id_usuario === id);
    if (!cuenta) return [404, { statusCode: 404, message: 'No encontrada' }];
    cuenta.habilitada = habilitada;
    anotar(
      habilitada ? 'CUENTA_HABILITADA' : 'CUENTA_DESHABILITADA',
      quien,
      cuenta,
    );
    return [200, { id_usuario: id, habilitada }];
  }),
};

createServer((req, res) => {
  let texto = '';
  req.on('data', (parte) => (texto += parte));
  req.on('end', () => {
    const id = /^\/cuentas\/([\w-]+)\/estado$/.exec(req.url)?.[1];
    const url = id ? '/cuentas/:id/estado' : req.url;
    const ruta = rutas[`${req.method} ${url}`];
    if (!ruta) return enviar(res, 404, { statusCode: 404 });
    let cuerpo = {};
    try {
      cuerpo = texto ? JSON.parse(texto) : {};
    } catch {
      return enviar(res, 400, { statusCode: 400 });
    }
    const [estado, respuesta] = ruta(cuerpo, deToken(req), id);
    enviar(res, estado, respuesta);
  });
}).listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
