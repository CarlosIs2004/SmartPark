import { CodigoService } from './codigo.service';
import { ConfigService } from '@nestjs/config';

describe('CodigoService - pruebas unitarias', () => {
  const service = new CodigoService({
    getOrThrow: () => 'semilla-solo-de-pruebas-con-suficiente-longitud',
  } as unknown as ConfigService);

  it('U01 genera un código de seis dígitos', () => {
    expect(service.generar()).toMatch(/^\d{6}$/);
  });

  it('U02 nunca almacena el código en texto plano', () => {
    const resumen = service.resumen('123456');
    expect(resumen).toMatch(/^[a-f0-9]{64}$/);
    expect(resumen).not.toBe('123456');
  });

  it('U03 distingue un código correcto de otro incorrecto', () => {
    const resumen = service.resumen('123456');
    expect(service.coincide('123456', resumen)).toBe(true);
    expect(service.coincide('999999', resumen)).toBe(false);
  });

  it('U04 rechaza formatos inválidos sin lanzar', () => {
    const resumen = service.resumen('123456');
    expect(service.coincide('12345', resumen)).toBe(false);
    expect(service.coincide('1234567', resumen)).toBe(false);
    expect(service.coincide('12a456', resumen)).toBe(false);
    expect(service.coincide('123456', resumen.slice(0, 63))).toBe(false);
    expect(service.coincide('123456', resumen.toUpperCase())).toBe(false);
  });

  it('U05 genera siempre seis dígitos, incluidos ceros a la izquierda', () => {
    for (let i = 0; i < 2000; i++) expect(service.generar()).toMatch(/^\d{6}$/);
  });
});
