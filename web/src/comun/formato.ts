const hora = new Intl.DateTimeFormat('es-EC', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const fecha = new Intl.DateTimeFormat('es-EC', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export const aHora = (iso: string) => hora.format(new Date(iso));
export const aFecha = (iso: string) => fecha.format(new Date(iso));
export const aDinero = (valor: number) =>
  `USD ${valor.toFixed(2).replace('.', ',')}`;

/** Remaining time as m:ss, or null when it ran out. */
export function cuentaRegresiva(limite: string, ahora: number): string | null {
  const segundos = Math.ceil((new Date(limite).getTime() - ahora) / 1000);
  if (segundos <= 0) return null;
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}

/** Amount typed by a person, with comma or dot. Null when it is not one. */
export function leerDinero(texto: string): number | null {
  return /^\d+([.,]\d{1,2})?$/.test(texto.trim())
    ? Number(texto.trim().replace(',', '.'))
    : null;
}
