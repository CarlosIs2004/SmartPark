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
