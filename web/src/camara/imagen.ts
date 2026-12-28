/** Base64 characters Parqueo accepts: 67 KB of image. */
const MAXIMO = 89_000;

// From best to lightest: the first one that fits is used.
const INTENTOS = [
  [960, 0.8],
  [960, 0.6],
  [640, 0.6],
  [480, 0.5],
  [320, 0.4],
] as const;

/** JPEG of a frame or photo in base64, as light as Parqueo needs it. */
export function aJpeg(
  origen: CanvasImageSource,
  ancho: number,
  alto: number,
): string {
  let imagen = '';
  for (const [lado, calidad] of INTENTOS) {
    const escala = Math.min(1, lado / Math.max(ancho, alto));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    lienzo
      .getContext('2d')!
      .drawImage(origen, 0, 0, lienzo.width, lienzo.height);
    imagen = lienzo.toDataURL('image/jpeg', calidad).split(',')[1];
    if (imagen.length <= MAXIMO) break;
  }
  return imagen;
}
