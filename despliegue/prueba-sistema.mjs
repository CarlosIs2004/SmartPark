// System test of the backend: the three microservices (Identidad, Parqueo,
// Mapas) running together, as docker compose starts them, over HTTP.
// node despliegue/prueba-sistema.mjs
// IDENTIDAD_URL (:3000), PARQUEO_URL (:3001), MAPAS_URL (:3002) and
// CORREO_URL (:8025, Mailpit) on 127.0.0.1.
// Uses the demo accounts of despliegue/identidad/90_cuentas_demo.sql.
// Each service has its own detailed tests; this one checks the contract
// between them and one complete stay, the way the demo will run it.

const IDENTIDAD = process.env.IDENTIDAD_URL ?? 'http://127.0.0.1:3000';
const PARQUEO = process.env.PARQUEO_URL ?? 'http://127.0.0.1:3001';
const MAPAS = process.env.MAPAS_URL ?? 'http://127.0.0.1:3002';
const CORREO = process.env.CORREO_URL ?? 'http://127.0.0.1:8025';
const CLAVE = 'smartpark1';
const placa = `SIS-${Math.floor(1000 + Math.random() * 9000)}`;

let fallos = 0;
const comprobar = (nombre, condicion, detalle = '') => {
  console.log(`${condicion ? 'ok  ' : 'FALLA'} ${nombre}${detalle ? ` · ${detalle}` : ''}`);
  if (!condicion) fallos += 1;
  return condicion;
};

async function pedir(base, ruta, { metodo = 'GET', token, cuerpo } = {}) {
  const respuesta = await fetch(base + ruta, {
    method: metodo,
    headers: {
      ...(cuerpo && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  const texto = await respuesta.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  return { estado: respuesta.status, datos };
}

/** Stops at the first broken step: the next ones depend on it. */
function exigir(nombre, condicion, detalle) {
  if (!comprobar(nombre, condicion, detalle)) {
    console.error(`\nSe detiene: «${nombre}» es necesario para seguir.`);
    process.exit(1);
  }
}

async function ingresar(username) {
  const { estado, datos } = await pedir(IDENTIDAD, '/auth/login', {
    metodo: 'POST',
    cuerpo: { username, password: CLAVE },
  });
  exigir(`Identidad: inicia sesión ${username}`, estado < 300 && datos?.access_token, `HTTP ${estado}`);
  return datos.access_token;
}

const encargado = await ingresar('encargado01');
const mensual = await ingresar('mensual01');
const enc = (ruta, opciones = {}) => pedir(PARQUEO, ruta, { ...opciones, token: encargado });

// RNF-03: Parqueo trusts only the roles Identidad gives for the token.
comprobar('RNF-03 sin sesión se rechaza', (await pedir(PARQUEO, '/encargado/estancias')).estado === 401);
comprobar(
  'RNF-03 token inventado se rechaza',
  (await pedir(PARQUEO, '/encargado/estancias', { token: 'inventado' })).estado === 401,
);
comprobar(
  'RNF-03 un conductor mensual no opera como encargado',
  (await pedir(PARQUEO, '/encargado/estancias', { token: mensual })).estado === 403,
);
exigir('Parqueo acepta al encargado de Identidad', (await enc('/encargado/estancias')).estado === 200);

// The panel makes about 100 authenticated requests a minute and Parqueo asks
// Identidad for each one; Identidad's per-address limit once cut it off at 60.
const rafaga = [];
for (let i = 0; i < 90; i++) rafaga.push((await enc('/encargado/estancias')).estado);
const rechazadas = rafaga.filter((estado) => estado !== 200);
comprobar(
  'El panel no se corta: 90 consultas seguidas del encargado',
  rechazadas.length === 0,
  rechazadas.length ? `${rechazadas.length} con HTTP ${rechazadas[0]}, la primera en la n.º ${rafaga.findIndex((e) => e !== 200) + 1}` : '',
);

// PR-01: entrance, QR, destination and spot.
// Bytes that start like a JPEG: enough for Parqueo, which does not open them.
const imagen = Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64');
const lectura = await enc('/simulacion/lectura-entrada', { metodo: 'POST', cuerpo: { placa, imagen } });
exigir('RF-01 lectura simulada de la placa', lectura.estado < 300 && lectura.datos?.id_estancia, `HTTP ${lectura.estado}`);
const id = lectura.datos.id_estancia;
const imagenes = () => enc(`/encargado/estancias/${id}/imagenes`);
comprobar('RF-02 la imagen de entrada queda con la estancia', (await imagenes()).datos?.entrada === imagen);
const qr = await enc(`/entrada/${id}/qr`, { metodo: 'POST' });
exigir('RF-03 QR emitido', qr.estado < 300 && qr.datos?.token);
const conductor = (ruta, opciones = {}) => pedir(PARQUEO, `/conductor${ruta}`, { ...opciones, token: qr.datos.token });
comprobar('RNF-04 otro token no ve la estancia (CP-06)', (await pedir(PARQUEO, '/conductor/estancia', { token: 'ajeno' })).estado === 401);
exigir('El conductor abre la sesión con el QR', (await conductor('/sesion', { metodo: 'POST' })).estado < 300);

// Microservice 3: Mapas owns the plan and the nearest order (RF-05, RF-15).
// Its ids are its own: zones match by name and spots by code.
const plano = await pedir(MAPAS, '/plano');
exigir('Mapas: plano con 18 puestos y 3 destinos', plano.estado === 200 && plano.datos.puestos.length === 18 && plano.datos.zonas.filter((z) => z.es_destino).length === 3);
comprobar('Mapas: el plano no expone estados ni datos de conductores', !/estado|placa|estancia/.test(JSON.stringify(plano.datos)));
const mapa = (await pedir(PARQUEO, '/mapa')).datos;
comprobar(
  'Parqueo arma su mapa con la geometría de Mapas',
  plano.datos.puestos.every((p) => mapa.puestos.some((q) => q.codigo === p.codigo && q.coord_x === p.coord_x)),
);
const destino = mapa.zonas.find((z) => z.es_destino);
const zonaMapas = plano.datos.zonas.find((z) => z.nombre === destino.nombre);
const orden = plano.datos.cercania[zonaMapas.id_zona];
const libres = new Set(mapa.puestos.filter((p) => p.estado === 'DISPONIBLE').map((p) => p.codigo));
const esperado = orden.find((codigo) => libres.has(codigo));
const ruta = await pedir(MAPAS, `/rutas/${esperado}`);
comprobar('RF-07 Mapas traza la ruta desde la entrada', ruta.estado === 200 && ruta.datos.puntos.length > 1, `${ruta.datos?.largo_m} m`);
const asignada = await conductor('/destino', { metodo: 'POST', cuerpo: { id_zona: destino.id_zona } });
const puesto = asignada.datos?.puesto?.codigo;
exigir('RF-05 puesto asignado al elegir destino', asignada.estado < 300 && puesto, `${destino.nombre} → ${puesto}`);
comprobar('RF-05 es el primer puesto libre en el orden de cercanía de Mapas', puesto === esperado, `esperado ${esperado}`);
const estadoPuesto = async () =>
  (await pedir(PARQUEO, '/mapa')).datos.puestos.find((p) => p.codigo === puesto)?.estado;
comprobar('RF-05 el puesto queda «En reserva»', (await estadoPuesto()) === 'EN_RESERVA');

const ingreso = await enc('/simulacion/talanquera-entrada', { metodo: 'POST', cuerpo: { id_estancia: id } });
exigir('RF-08 ingreso por la talanquera', ingreso.estado < 300 && ingreso.datos?.estado === 'ACTIVA', ingreso.datos?.estado);
comprobar('RF-08 el puesto sigue «En reserva» tras ingresar', (await estadoPuesto()) === 'EN_RESERVA');

// PR-04: charge and exit.
const sinPago = await enc('/simulacion/lectura-salida', { metodo: 'POST', cuerpo: { placa } });
comprobar('RN-07 sin pago no sale (CP-03)', sinPago.estado === 409, sinPago.datos?.codigo);
const liquidacion = await enc(`/encargado/estancias/${id}/liquidacion`, { metodo: 'POST' });
exigir('RF-09 cobro calculado', liquidacion.estado < 300 && liquidacion.datos?.pendiente > 0, `USD ${liquidacion.datos?.pendiente}`);
const otroMonto = await enc(`/encargado/estancias/${id}/pagos`, {
  metodo: 'POST',
  cuerpo: { monto: liquidacion.datos.pendiente + 1, metodo: 'EFECTIVO' },
});
comprobar('RN-07 un monto distinto se rechaza', otroMonto.estado === 409, otroMonto.datos?.codigo);
const pago = await enc(`/encargado/estancias/${id}/pagos`, {
  metodo: 'POST',
  cuerpo: { monto: liquidacion.datos.pendiente, metodo: 'TARJETA', referencia: 'SIS-001' },
});
exigir('RF-10 pago confirmado', pago.estado < 300, `HTTP ${pago.estado}`);
const salida = await enc('/simulacion/lectura-salida', { metodo: 'POST', cuerpo: { placa } });
exigir('RF-11 salida autorizada con la placa', salida.estado < 300, `HTTP ${salida.estado} ${salida.datos?.codigo ?? ''}`);
comprobar('RF-12 el puesto vuelve a «Disponible» (CP-05)', (await estadoPuesto()) === 'DISPONIBLE');
comprobar('Las imágenes se borran al cerrar la estancia', (await imagenes()).datos?.entrada === null);
comprobar('RF-12 el QR queda revocado (CP-05)', (await conductor('/estancia')).estado === 401);

// PR-05: monthly pass for a verified Identidad account (RF-21, RF-22).
const placaMensual = `MEN-${Math.floor(1000 + Math.random() * 9000)}`;
const registro = await enc('/mensualidades', {
  metodo: 'POST',
  cuerpo: { username: 'mensual01', placa: placaMensual, metodo: 'EFECTIVO' },
});
comprobar('RF-21 mensualidad de una cuenta verificada en Identidad', registro.estado < 300, `HTTP ${registro.estado}`);
const propias = await pedir(PARQUEO, '/cuenta/mensualidades', { token: mensual });
comprobar(
  'El conductor mensual ve su mensualidad vigente',
  propias.estado === 200 && propias.datos.some((m) => m.placa === placaMensual && m.vigente),
);

// RF-24 (CP-16): an attendant creates another one, who defines the password with
// the code of the e-mail and works in Parqueo until the account is disabled.
const nuevo = `enc_${Date.now().toString(36)}`;
const cuenta = { nombres: 'Luis', apellidos: 'Vera', username: nuevo, correo: `${nuevo}@smartpark.test` };
comprobar('RF-24 sin sesión no se crean cuentas', (await pedir(IDENTIDAD, '/cuentas/encargados', { metodo: 'POST', cuerpo: cuenta })).estado === 401);
const creada = await pedir(IDENTIDAD, '/cuentas/encargados', { metodo: 'POST', token: encargado, cuerpo: cuenta });
exigir('RF-24 cuenta creada, pendiente de activación', creada.datos?.estado === 'PENDIENTE' && creada.datos.correo_enviado, `HTTP ${creada.estado}`);
const correo = await pedir(CORREO, `/view/latest.txt?query=${encodeURIComponent(`to:"${cuenta.correo}"`)}`);
const codigo = /Código: (\d{6})/.exec(correo.datos)?.[1];
exigir('RF-19 el código llega al correo simulado', codigo);
const activada = await pedir(IDENTIDAD, '/auth/verificar', { metodo: 'POST', cuerpo: { username: nuevo, codigo, password: 'ClaveNueva2026' } });
exigir('RF-24 el titular define su contraseña', activada.estado < 300, `HTTP ${activada.estado}`);
const entrarNuevo = () => pedir(IDENTIDAD, '/auth/login', { metodo: 'POST', cuerpo: { username: nuevo, password: 'ClaveNueva2026' } });
const tokenNuevo = (await entrarNuevo()).datos?.access_token;
comprobar('RF-24 la cuenta activada opera en Parqueo', (await pedir(PARQUEO, '/encargado/estancias', { token: tokenNuevo })).estado === 200);
await pedir(IDENTIDAD, `/cuentas/${creada.datos.id_usuario}/estado`, { metodo: 'PATCH', token: encargado, cuerpo: { habilitada: false } });
comprobar('RF-24 deshabilitada, su sesión deja de servir en Parqueo', (await pedir(PARQUEO, '/encargado/estancias', { token: tokenNuevo })).estado === 401);
comprobar('RF-24 deshabilitada, no inicia sesión', (await entrarNuevo()).estado === 401);

// RNF-09: actions logged, the simulated ones marked as such.
const auditoria = await enc('/encargado/auditoria');
comprobar(
  'RNF-09 eventos simulados en el registro',
  auditoria.estado === 200 && auditoria.datos.some((a) => a.origen === 'SIMULADO' && a.codigo_estancia === lectura.datos.codigo),
);

console.log(fallos ? `\n${fallos} comprobación(es) fallaron.` : '\nSistema completo: todas las comprobaciones pasaron.');
process.exit(fallos ? 1 : 0);
