// Stand-in for Identidad with the same routes the web and Parqueo call.
// For local demos and browser tests only: accounts are fixed and in memory.
// node e2e/identidad-simulada.mjs   (PORT, 3000 by default)
import { createServer } from 'node:http';

const CODIGO = '123456';
const cuentas = new Map(
  [
    ['encargado01', 'smartpark1', ['ENCARGADO'], true, 'Eva', 'Mora'],
    ['mensual01', 'smartpark1', ['CONDUCTOR_MENSUAL'], true, 'Ana', 'Paz'],
    ['sinverificar', 'smartpark1', ['CONDUCTOR_MENSUAL'], false, 'Leo', 'Ruiz'],
  ].map(([username, password, roles, verificado, nombres, apellidos], i) => [
    username,
    {
      id_usuario: `${i + 1}${i + 1}${i + 1}${i + 1}${i + 1}${i + 1}${i + 1}${i + 1}-1111-4111-8111-111111111111`,
      username,
      password,
      roles,
      correo_verificado: verificado,
      nombres,
      apellidos,
    },
  ]),
);

const enviar = (res, estado, cuerpo) => {
  res.writeHead(estado, { 'content-type': 'application/json' });
  res.end(JSON.stringify(cuerpo));
};

const deToken = (req) =>
  cuentas.get((req.headers.authorization ?? '').replace('Bearer token-', ''));

const rutas = {
  'POST /auth/login': ({ username, password }) => {
    const c = cuentas.get(username);
    if (!c || c.password !== password)
      return [401, { statusCode: 401, message: 'Credenciales inválidas' }];
    if (!c.correo_verificado)
      return [401, { statusCode: 401, message: 'Correo no verificado' }];
    return [201, { access_token: `token-${username}` }];
  },
  'POST /auth/verificar': ({ username, codigo }) => {
    const c = cuentas.get(username);
    if (!c || c.correo_verificado || codigo !== CODIGO)
      return [
        400,
        { statusCode: 400, message: 'Código inválido, usado o caducado' },
      ];
    c.correo_verificado = true;
    return [201, { mensaje: 'Correo verificado; ya puede iniciar sesión' }];
  },
  // Only for repeated test runs: the account goes back to unverified.
  'POST /pruebas/reiniciar': () => {
    cuentas.get('sinverificar').correo_verificado = false;
    return [201, {}];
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
  'GET /auth/admin/usuarios': (_, c) =>
    c?.roles.includes('ENCARGADO')
      ? [
          200,
          [...cuentas.values()].map(
            ({
              id_usuario,
              username,
              correo_verificado,
              nombres,
              apellidos,
            }) => ({
              id_usuario,
              username,
              correo_verificado,
              nombres,
              apellidos,
            }),
          ),
        ]
      : [403, { statusCode: 403, message: 'Forbidden' }],
};

createServer((req, res) => {
  let texto = '';
  req.on('data', (parte) => (texto += parte));
  req.on('end', () => {
    const ruta = rutas[`${req.method} ${req.url}`];
    if (!ruta) return enviar(res, 404, { statusCode: 404 });
    let cuerpo = {};
    try {
      cuerpo = texto ? JSON.parse(texto) : {};
    } catch {
      return enviar(res, 400, { statusCode: 400 });
    }
    const [estado, respuesta] = ruta(cuerpo, deToken(req));
    enviar(res, estado, respuesta);
  });
}).listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
