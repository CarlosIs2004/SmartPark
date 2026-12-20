// Copies the OCR engine (tesseract.js) into public/ocr so the plate reader
// works without a CDN. Runs before dev and build.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const carpeta = (paquete) =>
  dirname(require.resolve(`${paquete}/package.json`));
const destino = join(import.meta.dirname, '..', 'public', 'ocr');
mkdirSync(destino, { recursive: true });
const archivos = [
  [carpeta('tesseract.js'), 'dist/worker.min.js'],
  [carpeta('tesseract.js-core'), 'tesseract-core-lstm.wasm.js'],
  [carpeta('tesseract.js-core'), 'tesseract-core-simd-lstm.wasm.js'],
  [carpeta('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'],
];
for (const [base, archivo] of archivos) {
  copyFileSync(join(base, archivo), join(destino, archivo.split('/').pop()));
}
