import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';

// One plate per run: the database keeps the stays of earlier runs.
const placaNueva = () =>
  `E${String.fromCharCode(65 + Math.floor(Math.random() * 26))}T-${Math.floor(
    1000 + Math.random() * 9000,
  )}`;

async function entrarAlPanel(contexto: BrowserContext) {
  const panel = await contexto.newPage();
  await panel.goto('/panel');
  await panel.getByLabel('Usuario').fill('encargado01');
  await panel.getByLabel('Contraseña').fill('smartpark1');
  await panel.getByRole('button', { name: 'Ingresar' }).click();
  await expect(
    panel.getByRole('heading', { name: 'Panel general' }),
  ).toBeVisible();
  return panel;
}

async function leerEnLaEntrada(panel: Page, placa: string) {
  await panel.getByRole('link', { name: /Simulación de eventos/ }).click();
  await panel.getByLabel('Placa a leer en la entrada').fill(placa);
  await panel.getByRole('button', { name: 'Leer placa en la entrada' }).click();
  await expect(
    panel.getByText('Placa leída. Revise la pantalla'),
  ).toBeVisible();
}

async function celular(browser: Browser) {
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  return { contexto, pagina: await contexto.newPage() };
}

/** Reads the link inside the QR of the entrance screen. */
async function enlaceDelQr(contexto: BrowserContext, placa: string) {
  const entrada = await contexto.newPage();
  await entrada.goto('/entrada');
  await expect(entrada.locator('.placa')).toHaveText(placa);
  const enlace = await entrada
    .locator('[data-enlace]')
    .getAttribute('data-enlace');
  expect(enlace).toMatch(/\/c#.+/);
  return { entrada, enlace: enlace! };
}

test('conductor ocasional: entrada, puesto, confirmación, pago y salida', async ({
  browser,
}) => {
  const placa = placaNueva();
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);
  await leerEnLaEntrada(panel, placa);
  const { entrada, enlace } = await enlaceDelQr(oficina, placa);

  // The driver scans the QR: the token leaves the address bar (RNF-04).
  const { contexto: telefono, pagina: movil } = await celular(browser);
  await movil.goto(enlace);
  await expect(
    movil.getByRole('heading', { name: '¿A qué bloque se dirige?' }),
  ).toBeVisible();
  expect(movil.url()).not.toContain('#');
  await expect(movil.locator('.placa-texto')).toHaveText(placa);
  // The monthly driver reaches the account only from the QR access.
  await expect(
    movil.getByRole('link', { name: 'Ver mi mensualidad' }),
  ).toHaveAttribute('href', '/cuenta');
  await movil.getByRole('button', { name: 'Bloque A' }).click();
  await expect(
    movil.getByRole('link', { name: 'Ver mi mensualidad' }),
  ).toHaveAttribute('href', '/cuenta');
  const puesto = (await movil
    .locator('.puesto-asignado strong')
    .textContent())!;
  expect(puesto).toMatch(/^[A-C]-\d{2}$/);
  await expect(movil.getByRole('timer')).toContainText('Reserva');
  await expect(entrada.getByText(`Puesto ${puesto}`)).toBeVisible();

  // The gate goes up (simulated event).
  await panel
    .getByRole('button', { name: /Levantar la talanquera de entrada/ })
    .click();
  await expect(panel.getByText('Talanquera levantada.')).toBeVisible();

  // RF-16: the button turns on only after a minute still inside the radius.
  await movil
    .getByRole('button', { name: `Llevar el auto a ${puesto}` })
    .click();
  const estacione = movil.getByRole('button', { name: 'Estacioné aquí' });
  await expect(estacione).toBeDisabled();
  await expect(
    movil.getByText(`Llegó a ${puesto}. Manténgase quieto`),
  ).toBeVisible();
  await expect(estacione).toBeEnabled({ timeout: 90_000 });
  await estacione.click();
  await expect(movil.getByText('Su vehículo está registrado')).toBeVisible();
  await expect(movil.getByText('Estacionado')).toBeVisible();

  // RF-14: walking route back from a zone.
  await movil
    .getByLabel('¿Dónde está ahora?')
    .selectOption({ label: 'Vestíbulo' });
  await expect(
    movil.getByText(new RegExp(`m a pie hasta ${puesto}`)),
  ).toBeVisible();

  // The map of the panel shows the plate on its spot.
  await panel.getByRole('link', { name: /Panel general/ }).click();
  await expect(panel.locator(`[data-puesto="${puesto}"]`)).toContainText(placa);

  // P-05: stop the time and charge the exact amount.
  await panel.getByRole('link', { name: /Estancia y pago/ }).click();
  await panel
    .getByRole('row', { name: new RegExp(placa) })
    .getByRole('button', { name: 'Cobrar' })
    .click();
  await panel
    .getByRole('button', { name: /Detener tiempo y calcular cobro/ })
    .click();
  await expect(panel.getByText('Total a pagar')).toBeVisible();
  await panel.getByLabel('Método').selectOption('TARJETA');
  await panel.getByLabel('Referencia').fill('VOUCHER-001');
  await panel.getByRole('button', { name: 'Confirmar pago (RF-10)' }).click();
  await expect(panel.getByText(`Pago de ${placa} confirmado.`)).toBeVisible();
  await expect(movil.getByText('Pago confirmado')).toBeVisible();

  // P-06: the exit camera reads the plate and the stay closes (RF-12).
  await panel
    .getByRole('link', { name: /Validación y cierre de salida/ })
    .click();
  await panel
    .getByRole('row', { name: new RegExp(placa) })
    .getByRole('button', { name: 'Leer placa y autorizar salida' })
    .click();
  await expect(panel.getByText(`Salida de ${placa} autorizada`)).toBeVisible();
  await expect(movil.getByText('Estancia cerrada')).toBeVisible();

  await telefono.close();
  await oficina.close();
});

test('placa corregida, vehículo sin celular y salida manual de un vehículo sin placa', async ({
  browser,
}) => {
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);

  // Failed reading: the request waits for the attendant (RF-02).
  await panel.getByRole('link', { name: /Simulación de eventos/ }).click();
  await panel
    .getByRole('button', { name: 'Simular lectura fallida (placa sucia)' })
    .click();
  await panel
    .getByRole('link', { name: /Registro y corrección de placas/ })
    .click();
  // Its request is the newest one waiting; older runs may have left others.
  await panel
    .locator('tbody tr')
    .last()
    .getByRole('button', { name: 'Atender' })
    .click();
  await expect(panel.locator('.camara b')).toHaveText('D?M-12?4');
  await panel.getByLabel('Marca').fill('Chevrolet');
  await panel.getByLabel('Color').fill('gris');
  await panel.getByLabel('Modelo').fill('Onix');
  await panel
    .getByRole('button', { name: 'Asignar identificador provisional' })
    .click();
  await expect(
    panel.getByText('Identificador provisional asignado.'),
  ).toBeVisible();

  // RN-09: the driver has no phone, the attendant assigns and confirms the spot.
  await panel.getByRole('link', { name: /Panel general/ }).click();
  await panel.getByRole('button', { name: 'Atender sin celular' }).click();
  await expect(panel.getByText('Puesto asignado.')).toBeVisible();
  await panel.getByRole('button', { name: /Levantar la talanquera/ }).click();
  const fila = panel.getByRole('row', { name: /Chevrolet Onix gris/ });
  await fila.getByRole('button', { name: 'Registrar puesto' }).click();
  await expect(fila.getByText('Confirmado')).toBeVisible();

  // Charge, then the manual exit with the three checks (RF-11).
  await fila.getByRole('link', { name: 'Cobrar' }).click();
  await panel.getByRole('button', { name: /Detener tiempo/ }).click();
  await panel.getByRole('button', { name: 'Confirmar pago (RF-10)' }).click();
  await expect(panel.getByText(/Pago de SP-\d+ confirmado/)).toBeVisible();
  await panel
    .getByRole('link', { name: /Validación y cierre de salida/ })
    .click();
  const salida = panel.getByRole('row', { name: /Chevrolet Onix gris/ });
  const autorizar = salida.getByRole('button', { name: 'Autorizar salida' });
  await salida
    .getByLabel('Motivo de la salida manual')
    .fill('Vehículo sin placa');
  await expect(autorizar).toBeDisabled();
  for (const casilla of await salida.getByRole('checkbox').all())
    await casilla.check();
  await autorizar.click();
  await expect(panel.getByText(/autorizada manualmente/)).toBeVisible();
  await oficina.close();
});

/** P-08 and P-10: the holder of a new account defines the password. */
async function activarCuenta(pagina: Page, usuario: string) {
  await pagina.getByRole('button', { name: /Primer ingreso/ }).click();
  await pagina.getByLabel('Usuario').fill(usuario);
  await pagina.getByLabel(/Contraseña nueva/).fill('ClaveNueva2026');
  await pagina.getByLabel('Código de verificación').fill('000000');
  await pagina.getByRole('button', { name: 'Activar e ingresar' }).click();
  await expect(
    pagina.getByText(/Código incorrecto, vencido o ya usado/),
  ).toBeVisible();
  await pagina.getByLabel('Código de verificación').fill('123456');
  await pagina.getByRole('button', { name: 'Activar e ingresar' }).click();
}

const usuarioNuevo = (prefijo: string) =>
  `${prefijo}${Date.now().toString(36)}`;

test('cuentas de encargado: crear, activar y deshabilitar (RF-24, CP-16)', async ({
  browser,
}) => {
  const usuario = usuarioNuevo('enc');
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);
  await panel.getByRole('link', { name: /Cuentas de encargado/ }).click();
  await expect(panel.getByRole('row', { name: /^encargado01 / })).toContainText(
    'Su cuenta',
  );
  await panel.getByLabel('Nombres').fill('Luis');
  await panel.getByLabel('Apellidos').fill('Vera');
  await panel.getByLabel('Usuario').fill(usuario);
  await panel.getByLabel('Correo').fill(`${usuario}@smartpark.test`);
  await panel.getByRole('button', { name: 'Crear cuenta' }).click();
  const fila = panel.getByRole('row', { name: new RegExp(`^${usuario} `) });
  await expect(fila).toContainText('Pendiente de activación');

  const otra = await browser.newContext();
  const nuevo = await otra.newPage();
  await nuevo.goto('/panel');
  await activarCuenta(nuevo, usuario);
  await expect(
    nuevo.getByRole('heading', { name: 'Panel general' }),
  ).toBeVisible();

  await expect(fila).toContainText('Habilitada', { timeout: 15_000 });
  await fila.getByRole('button', { name: 'Deshabilitar' }).click();
  await expect(fila).toContainText('Deshabilitada');
  await expect(panel.locator('.registro')).toContainText(
    `encargado01 deshabilitó la cuenta ${usuario}`,
  );
  // The open session ends and the account cannot sign in again.
  await expect(
    nuevo.getByRole('heading', { name: 'Acceso del encargado' }),
  ).toBeVisible();
  await nuevo.getByLabel('Usuario').fill(usuario);
  await nuevo.getByLabel('Contraseña').fill('ClaveNueva2026');
  await nuevo.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(nuevo.getByText('Credenciales inválidas')).toBeVisible();
  await otra.close();
  await oficina.close();
});

test('conductor mensual: el encargado lo registra, activa su cuenta y ve su mensualidad', async ({
  browser,
}) => {
  const usuario = usuarioNuevo('men');
  const placa = placaNueva();
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);
  await panel.getByRole('link', { name: /Conductores mensuales/ }).click();
  await panel.getByLabel('Nombres').fill('Ana');
  await panel.getByLabel('Apellidos').fill('Paz');
  await panel.getByLabel('Usuario', { exact: true }).fill(usuario);
  await panel.getByLabel('Correo').fill(`${usuario}@smartpark.test`);
  await panel.getByLabel('Identificación (ficticia)').fill(`FIC-${usuario}`);
  await panel.getByRole('button', { name: 'Registrar conductor' }).click();
  const fila = panel.getByRole('row', { name: new RegExp(`^${usuario} `) });
  await expect(fila).toContainText('Sin verificar');
  await expect(fila).toContainText(`FIC-${usuario}`);

  const { contexto: telefono, pagina: movil } = await celular(browser);
  await movil.goto('/cuenta');
  await activarCuenta(movil, usuario);
  await expect(
    movil.getByRole('heading', { name: `Hola, ${usuario}` }),
  ).toBeVisible();
  await expect(
    movil.getByRole('link', { name: 'Volver a mi estancia' }),
  ).toHaveAttribute('href', '/estancia');

  // The attendant registers the pass for the verified account (RF-21).
  await panel.reload();
  await panel
    .getByRole('row', { name: new RegExp(`^${usuario} `) })
    .getByRole('button', { name: 'Registrar mensualidad' })
    .click();
  await panel.getByLabel('Placa', { exact: true }).fill(placa);
  await panel.getByRole('button', { name: 'Registrar y cobrar' }).click();
  await expect(panel.getByText('Mensualidad registrada.')).toBeVisible();
  await expect(
    panel.getByRole('row', { name: new RegExp(placa) }),
  ).toContainText('Vigente');

  await movil.reload();
  await expect(movil.getByText('Mensualidad vigente')).toBeVisible();
  await expect(movil.getByText(placa).first()).toBeVisible();
  await telefono.close();
  await oficina.close();
});

test('un acceso que no es de la estancia no muestra datos (CP-06)', async ({
  page,
}) => {
  await page.goto('/c#token-que-no-existe');
  await expect(
    page.getByText('Acceso no válido', { exact: true }),
  ).toBeVisible();
  expect(page.url()).not.toContain('token-que-no-existe');
  await expect(page.getByRole('link', { name: 'Ir al inicio' })).toHaveCount(0);
  await page.goto('/estancia');
  await expect(page).toHaveURL(/\/estancia$/);
  await expect(
    page.getByText('Escanee el código de la entrada', { exact: true }),
  ).toBeVisible();
});

test('la raíz solo muestra el acceso del encargado', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/panel$/);
  await expect(
    page.getByRole('heading', { name: 'Acceso del encargado' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mi cuenta' })).toHaveCount(0);
  await expect(page.getByText(/conductor mensual/i)).toHaveCount(0);
});

test('una placa que ya está dentro alerta al encargado', async ({
  browser,
}) => {
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);
  const placa = placaNueva();
  await leerEnLaEntrada(panel, placa);
  await panel.getByRole('link', { name: /Panel general/ }).click();
  await panel.getByRole('button', { name: 'Atender sin celular' }).click();
  await panel.getByRole('button', { name: /Levantar la talanquera/ }).click();
  await expect(
    panel.getByRole('row', { name: new RegExp(placa) }),
  ).toBeVisible();

  // The same plate at the entrance again: rejected, with an alert (10.1).
  await panel.getByRole('link', { name: /Simulación de eventos/ }).click();
  await panel.getByLabel('Placa a leer en la entrada').fill(placa);
  await panel.getByRole('button', { name: 'Leer placa en la entrada' }).click();
  await expect(
    panel.getByText('La placa ya tiene una estancia en curso'),
  ).toBeVisible();
  await panel.getByRole('link', { name: /Panel general/ }).click();
  const alerta = panel.locator('.alerta', { hasText: placa });
  await expect(
    alerta.getByText(/La placa ya está dentro y se leyó otra vez/),
  ).toBeVisible();
  await alerta.getByRole('button', { name: 'Revisar' }).click();
  await alerta.getByLabel('Solución registrada').fill('Placa duplicada');
  await alerta.getByRole('button', { name: 'Resolver' }).click();
  await expect(alerta).toHaveCount(0);
  await oficina.close();
});

test('el panel avisa «Parqueadero lleno» (RF-06)', async ({ browser }) => {
  const oficina = await browser.newContext();
  const panel = await entrarAlPanel(oficina);
  const aviso = panel.getByText('Parqueadero lleno', { exact: true });
  await expect(panel.locator('.kpi.verde b')).toHaveText(/\d+/);
  await expect(aviso).toBeHidden();

  // Filling the 18 spots would leave the database full for the next tests.
  await oficina.route('**/api/parqueo/mapa', async (ruta) => {
    const respuesta = await ruta.fetch();
    const mapa = await respuesta.json();
    for (const p of mapa.puestos) p.estado = 'OCUPADO';
    mapa.resumen = { DISPONIBLE: 0, EN_RESERVA: 0, OCUPADO: 18 };
    await ruta.fulfill({ response: respuesta, json: mapa });
  });
  await expect(aviso).toBeVisible();
  await oficina.unrouteAll({ behavior: 'ignoreErrors' });
  await expect(aviso).toBeHidden();
  await oficina.close();
});
