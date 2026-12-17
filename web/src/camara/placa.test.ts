import { describe, expect, it } from 'vitest';
import { extraerPlaca } from './placa';

describe('extraerPlaca (lectura de la cámara)', () => {
  it('lee una placa con guion', () => {
    expect(extraerPlaca('PCQ-5521')).toBe('PCQ-5521');
  });
  it('acepta espacio o nada entre letras y números, y tres dígitos', () => {
    expect(extraerPlaca('abc 123')).toBe('ABC-123');
    expect(extraerPlaca('GBA1234')).toBe('GBA-1234');
  });
  it('corrige las confusiones típicas del OCR según la posición', () => {
    expect(extraerPlaca('P0Q-SS2I')).toBe('POQ-5521');
    expect(extraerPlaca('8CD-O1B7')).toBe('BCD-0187');
  });
  it('ignora el texto alrededor de la placa', () => {
    expect(extraerPlaca('ECUADOR\nPCQ-5521\nPICHINCHA')).toBe('PCQ-5521');
  });
  it('devuelve null si no hay una placa', () => {
    expect(extraerPlaca('')).toBeNull();
    expect(extraerPlaca('SMARTPARK')).toBeNull();
    expect(extraerPlaca('12-34')).toBeNull();
  });
});
