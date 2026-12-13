/** Returns the plate as ABC-1234, or null when the text is not a plate. */
export function normalizarPlaca(texto: string): string | null {
  const partes = /^([A-Z]{3})[- ]?(\d{3,4})$/.exec(texto.trim().toUpperCase());
  return partes && `${partes[1]}-${partes[2]}`;
}
