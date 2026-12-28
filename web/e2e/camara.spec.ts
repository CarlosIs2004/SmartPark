import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

// RE-08: the plate is read with the camera and OCR in the browser. Chrome gets
// a fake camera that shows placa-camara.y4m (a PCQ-5521 plate).
const video = fileURLToPath(new URL('placa-camara.y4m', import.meta.url));
const foto = fileURLToPath(new URL('placa-camara.png', import.meta.url));

test.use({
  permissions: ['camera'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${video}`,
    ],
  },
});

test.beforeEach(async ({ page }) => {
  await page.goto('/panel');
  await page.getByLabel('Usuario').fill('encargado01');
  await page.getByLabel('Contraseña').fill('smartpark1');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('link', { name: /Simulación de eventos/ }).click();
});

test('@sistema RE-08 la cámara de entrada lee la placa y la entrada la recibe', async ({
  page,
  context,
}) => {
  const entradaPlaca = page.getByLabel('Placa a leer en la entrada');
  await entradaPlaca.fill('');
  await page
    .getByRole('button', { name: 'Usar la cámara del computador' })
    .first()
    .click();
  await expect(page.getByLabel('Vista de la cámara de entrada')).toBeVisible();
  // Wait for the fake camera to deliver frames, as a person would see them.
  await expect
    .poll(() =>
      page
        .getByLabel('Vista de la cámara de entrada')
        .evaluate(
          (v: HTMLVideoElement) => v.readyState >= 2 && v.videoWidth > 0,
        ),
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Capturar y leer placa' }).click();
  await expect(page.getByText('Placa reconocida: PCQ-5521')).toBeVisible({
    timeout: 60_000,
  });
  await expect(entradaPlaca).toHaveValue('PCQ-5521');

  await page.getByRole('button', { name: 'Leer placa en la entrada' }).click();
  const entrada = await context.newPage();
  await entrada.goto('/entrada');
  await expect(entrada.locator('.placa')).toHaveText('PCQ-5521');
  await page.getByRole('button', { name: 'Apagar cámara' }).click();
});

test('@sistema RE-08 la placa también se lee de una foto (cámara de salida)', async ({
  page,
}) => {
  await page.locator('input[type=file]').nth(1).setInputFiles(foto);
  await expect(page.getByText('Placa reconocida: PCQ-5521')).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByLabel('Placa leída en la salida')).toHaveValue(
    'PCQ-5521',
  );
});

test('@sistema CP-04 el encargado ve la imagen al corregir y la compara al salir', async ({
  page,
}) => {
  // The failed reading carries the image taken by the entrance camera.
  await page.locator('input[type=file]').first().setInputFiles(foto);
  await expect(page.getByText(/Placa reconocida/)).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByAltText('Imagen por enviar')).toBeVisible();
  await page.getByRole('button', { name: /Simular lectura fallida/ }).click();
  await expect(page.getByAltText('Imagen por enviar')).toBeHidden();
  await page.getByRole('link', { name: /Registro y corrección/ }).click();
  await page
    .locator('tbody tr')
    .last()
    .getByRole('button', { name: 'Atender' })
    .click();
  const seVe = (nombre: RegExp) =>
    expect
      .poll(() =>
        page
          .getByRole('img', { name: nombre })
          .evaluate((i: HTMLImageElement) => i.naturalWidth),
      )
      .toBeGreaterThan(100);
  await seVe(/Imagen de entrada de la solicitud/);

  // Vehicle without a plate, parked and paid.
  const color = `gris${Date.now().toString(36)}`;
  await page.getByLabel('Marca').fill('Kia');
  await page.getByLabel('Color').fill(color);
  await page.getByLabel('Modelo').fill('Rio');
  await page
    .getByRole('button', { name: 'Asignar identificador provisional' })
    .click();
  await page.getByRole('link', { name: /Panel general/ }).click();
  await page.getByRole('button', { name: 'Atender sin celular' }).click();
  await page.getByRole('button', { name: /Levantar la talanquera/ }).click();
  const fila = page.getByRole('row', { name: new RegExp(color) });
  await fila.getByRole('button', { name: 'Registrar puesto' }).click();
  await fila.getByRole('link', { name: 'Cobrar' }).click();
  await page.getByRole('button', { name: /Detener tiempo/ }).click();
  await page.getByRole('button', { name: 'Confirmar pago (RF-10)' }).click();
  await expect(page.getByText(/Pago de SP-\d+ confirmado/)).toBeVisible();

  // The exit asks for an image to compare with the one of the entrance (RF-11).
  await page.getByRole('link', { name: /Validación y cierre/ }).click();
  await fila.getByLabel('Motivo de la salida manual').fill('Sin placa');
  for (const casilla of await fila.getByRole('checkbox').all())
    await casilla.check();
  const autorizar = fila.getByRole('button', { name: 'Autorizar salida' });
  await autorizar.click();
  await expect(page.getByText(/Faltan comprobaciones/)).toBeVisible();
  await fila.getByRole('button', { name: /Comparar imágenes/ }).click();
  await seVe(/Imagen de ingreso de SP-/);
  await page.locator('input[type=file]').setInputFiles(foto);
  await seVe(/Imagen de salida de SP-/);
  await autorizar.click();
  await expect(page.getByText(/autorizada manualmente/)).toBeVisible();
  await expect(fila).toHaveCount(0);
});

test('@sistema RF-11 la imagen no se queda para el vehículo siguiente', async ({
  page,
}) => {
  const enviar = page.getByRole('button', { name: 'Leer placa en la salida' });
  const pendiente = page.getByAltText('Imagen por enviar');
  const camara = page.locator('input[type=file]').nth(1);
  const placa = page.getByLabel('Placa leída en la salida');

  // Nothing is sent while the plate is still being read.
  await camara.setInputFiles(foto);
  await expect(enviar).toBeDisabled();
  await expect(placa).toHaveValue('PCQ-5521', { timeout: 60_000 });
  await expect(pendiente).toBeVisible();

  // The reading is rejected: its image does not wait for another vehicle.
  await placa.fill('NAD-1234');
  await enviar.click();
  await expect(page.getByText(/no corresponde a un vehículo/)).toBeVisible();
  await expect(pendiente).toBeHidden();

  // An image without a plate does not keep the plate of the previous one.
  await camara.setInputFiles({
    name: 'sin-placa.png',
    mimeType: 'image/png',
    buffer: await page.locator('h1').screenshot(),
  });
  await expect(page.getByText(/No se reconoció una placa/)).toBeVisible({
    timeout: 60_000,
  });
  await expect(pendiente).toBeVisible();
  await expect(placa).toHaveValue('');
});
