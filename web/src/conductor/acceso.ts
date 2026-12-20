// The stay lasts hours, so the access has to survive closing the browser.
const CLAVE = 'smartpark.qr';

export const acceso = {
  leer: () => localStorage.getItem(CLAVE),
  guardar: (token: string) => localStorage.setItem(CLAVE, token),
  borrar: () => localStorage.removeItem(CLAVE),
};
