import { describe, expect, it } from 'vitest';
import { aErrorApi } from './api/cliente';
import { aDinero, cuentaRegresiva, leerDinero } from './comun/formato';
import {
  aUnidades,
  ENTRADA,
  largo,
  masCercano,
  mover,
  rutaHasta,
} from './mapa/geometria';

// Same coordinates as GET /mapa.
const puesto = (codigo: string, columna: number, y: number) => ({
  codigo,
  coord_x: (14 + 55 * columna + 24.5) / 4.4,
  coord_y: (y + 29) / 4.4,
});
const B12 = puesto('B-12', 2, 186);
const C03 = puesto('C-03', 2, 290);

describe('plano', () => {
  it('lleva desde la entrada hasta el lado abierto del puesto, por los carriles', () => {
    const ruta = rutaHasta(ENTRADA, B12).map(({ x, y }) => [
      Math.round(x * 10) / 10,
      Math.round(y * 10) / 10,
    ]);
    expect(ruta).toEqual([
      [62, 458],
      [62, 371],
      [6, 371],
      [6, 163],
      [148.5, 163],
      [148.5, 186],
    ]);
  });

  it('no pasa por el pasillo si ya está en el carril del puesto', () => {
    expect(rutaHasta({ x: 176 / 4.4, y: 39 / 4.4 }, B12)).toHaveLength(4);
    expect(largo(rutaHasta({ x: 176 / 4.4, y: 39 / 4.4 }, B12))).toBeCloseTo(
      (124 + 27.5 + 23) / 4.4,
    );
  });

  it('encuentra el puesto más cercano y no deja salir del plano', () => {
    expect(masCercano({ x: C03.coord_x, y: C03.coord_y + 1 }, [B12, C03])).toBe(
      C03,
    );
    const borde = aUnidades(mover({ x: 0, y: 0 }, -50, 500));
    expect(borde.x).toBeCloseTo(6);
    expect(borde.y).toBeCloseTo(464);
  });
});

describe('formato', () => {
  it('muestra dinero y cuentas regresivas', () => {
    expect(aDinero(2)).toBe('USD 2,00');
    const ahora = Date.parse('2026-12-14T10:00:00Z');
    expect(cuentaRegresiva('2026-12-14T10:04:05Z', ahora)).toBe('4:05');
    expect(cuentaRegresiva('2026-12-14T10:00:00Z', ahora)).toBeNull();
  });

  it('lee montos con coma o punto y rechaza lo demás', () => {
    expect([leerDinero('2,50'), leerDinero(' 2.5 '), leerDinero('3')]).toEqual([
      2.5, 2.5, 3,
    ]);
    for (const malo of ['', '2,505', '-1', 'dos', '1e3']) {
      expect(leerDinero(malo)).toBeNull();
    }
  });
});

describe('errores de los servicios', () => {
  it('conserva el código y el mensaje para la persona', () => {
    expect(
      aErrorApi(409, { codigo: 'PAGO_PENDIENTE', message: 'Falta el pago' }),
    ).toMatchObject({
      estado: 409,
      codigo: 'PAGO_PENDIENTE',
      message: 'Falta el pago',
    });
  });

  it('no muestra las listas de validación ni los errores internos', () => {
    expect(
      aErrorApi(400, { message: ['monto must be a number'] }).message,
    ).toBe('Revise los datos ingresados.');
    expect(aErrorApi(502, null).message).toContain('No hay conexión');
  });
});
