import { expect, test, type BrowserContext } from '@playwright/test';

// @sistema: runs against the complete stack (docker compose) with the real
// Identidad and its demo accounts (despliegue/identidad/90_cuentas_demo.sql).
// It checks that the pieces work together: nginx routes, JWT from Identidad
// accepted by Parqueo, Parqueo asking Identidad for verified accounts.
// The detailed flows live in flujos.spec.ts.

const placa = `SIS-${Math.floor(1000 + Math.random() * 9000)}`;

async function panel(contexto: BrowserContext) {
  const pagina = await contexto.newPage();
  await pagina.goto('/panel');
  await pagina.getByLabel('Usuario').fill('encargado01');
  await pagina.getByLabel('Contraseña').fill('smartpark1');
  await pagina.getByRole('button', { name: 'Ingresar' }).click();
  await expect(
    pagina.getByRole('heading', { name: 'Panel general' }),
  ).toBeVisible();
  return pagina;
}

test('@sistema ingreso, puesto, cobro y salida con los servicios reales', async ({
  browser,
}) => {
  const oficina = await browser.newContext();
  const encargado = await panel(oficina);
  await encargado.getByRole('link', { name: /Simulación de eventos/ }).click();
  await encargado.getByLabel('Placa a leer en la entrada').fill(placa);
  await encargado
    .getByRole('button', { name: 'Leer placa en la entrada' })
    .click();

  const entrada = await oficina.newPage();
  await entrada.goto('/entrada');
  await expect(entrada.locator('.placa')).toHaveText(placa);
  const enlace = await entrada
    .locator('[data-enlace]')
    .getAttribute('data-enlace');

  const telefono = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const movil = await telefono.newPage();
  await movil.goto(enlace!);
  await movil.getByRole('button', { name: 'Bloque B' }).click();
  const puesto = (await movil
    .locator('.puesto-asignado strong')
    .textContent())!;
  expect(puesto).toMatch(/^[A-C]-\d{2}$/);

  await encargado
    .getByRole('button', { name: /Levantar la talanquera de entrada/ })
    .click();
  await expect(encargado.getByText('Talanquera levantada.')).toBeVisible();

  await encargado.getByRole('link', { name: /Estancia y pago/ }).click();
  await encargado
    .getByRole('row', { name: new RegExp(placa) })
    .getByRole('button', { name: 'Cobrar' })
    .click();
  await encargado
    .getByRole('button', { name: /Detener tiempo y calcular cobro/ })
    .click();
  await encargado
    .getByRole('button', { name: 'Confirmar pago (RF-10)' })
    .click();
  await expect(
    encargado.getByText(`Pago de ${placa} confirmado.`),
  ).toBeVisible();
  // Without «Estacioné aquí» the phone shows the short version of the notice.
  await expect(
    movil.getByText(/pago ya está confirmado|Pago confirmado/),
  ).toBeVisible();

  await encargado
    .getByRole('link', { name: /Validación y cierre de salida/ })
    .click();
  await encargado
    .getByRole('row', { name: new RegExp(placa) })
    .getByRole('button', { name: 'Leer placa y autorizar salida' })
    .click();
  await expect(
    encargado.getByText(`Salida de ${placa} autorizada`),
  ).toBeVisible();
  await expect(movil.getByText('Estancia cerrada')).toBeVisible();

  // RNF-09: the actions are in the log with their origin.
  await encargado.getByRole('link', { name: /Panel general/ }).click();
  await expect(encargado.locator('.registro')).toContainText('simulado');
  await telefono.close();
  await oficina.close();
});

test('@sistema mensualidad de una cuenta verificada en Identidad', async ({
  browser,
}) => {
  const oficina = await browser.newContext();
  const encargado = await panel(oficina);
  await encargado.getByRole('link', { name: /Conductores mensuales/ }).click();
  await encargado
    .getByRole('row', { name: /^mensual01 / })
    .getByRole('button', { name: 'Registrar mensualidad' })
    .click();
  await encargado.getByLabel('Placa').fill(placa);
  await encargado.getByRole('button', { name: 'Registrar y cobrar' }).click();
  await expect(encargado.getByText('Mensualidad registrada.')).toBeVisible();

  const movil = await (await browser.newContext({ isMobile: true })).newPage();
  await movil.goto('/cuenta');
  await movil.getByLabel('Usuario').fill('mensual01');
  await movil.getByLabel('Contraseña').fill('smartpark1');
  await movil.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(movil.getByText('Mensualidad vigente')).toBeVisible();
  await expect(movil.getByText(placa).first()).toBeVisible();
  await oficina.close();
});

test('@sistema operaciones del encargado sin sesión se rechazan (RNF-03)', async ({
  request,
}) => {
  const sinSesion = await request.get('/api/parqueo/encargado/estancias');
  expect(sinSesion.status()).toBe(401);
  const tokenFalso = await request.get('/api/parqueo/encargado/estancias', {
    headers: { Authorization: 'Bearer token-inventado' },
  });
  expect(tokenFalso.status()).toBe(401);
  const login = await request.post('/api/identidad/auth/login', {
    data: { username: 'mensual01', password: 'smartpark1' },
  });
  const { access_token } = await login.json();
  const conductor = await request.get('/api/parqueo/encargado/estancias', {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  expect(conductor.status()).toBe(403);
});
