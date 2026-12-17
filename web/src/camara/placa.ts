// Ecuadorian plates: three letters and three or four digits (PCQ-5521).
const LETRA: Record<string, string> = {
  '0': 'O',
  '1': 'I',
  '2': 'Z',
  '5': 'S',
  '6': 'G',
  '8': 'B',
};
const DIGITO: Record<string, string> = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
  T: '7',
};

/**
 * Finds a plate in the text the OCR read. The letters and digits OCR mixes up
 * (O/0, I/1, S/5, B/8...) are fixed by position: letters first, then digits.
 */
export function extraerPlaca(texto: string): string | null {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9-]+/g, ' ');
  for (const [, a, b] of limpio.matchAll(
    /(?<![A-Z0-9])([A-Z0-9]{3})[-\s]?([A-Z0-9]{3,4})(?![A-Z0-9])/g,
  )) {
    const letras = [...a].map((c) => LETRA[c] ?? c).join('');
    const digitos = [...b].map((c) => DIGITO[c] ?? c).join('');
    const placa = `${letras}-${digitos}`;
    if (/^[A-Z]{3}-\d{3,4}$/.test(placa)) return placa;
  }
  return null;
}
