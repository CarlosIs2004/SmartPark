import { describe, it, expect } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { CreateRolDto } from './create-rol.dto';
import { UpdateRolDto } from './update-rol.dto';
import { AsignarRolDto } from './asignar-rol.dto';

// Devuelve las restricciones que fallaron agrupadas por propiedad
const erroresDe = async <T extends object>(
  clase: new () => T,
  datos: object,
): Promise<Record<string, string[]>> => {
  const errores: ValidationError[] = await validate(
    plainToInstance(clase, datos),
  );
  return Object.fromEntries(
    errores.map((e) => [e.property, Object.keys(e.constraints ?? {})]),
  );
};

describe('DTOs de Rol - validacion', () => {
  it('D01: CreateRolDto acepta datos validos', async () => {
    // ARRANGE
    const datos = {
      nombre: 'ADMINISTRADOR',
      descripcion: 'Acceso total al sistema',
      estado: true,
    };

    // ACT
    const errores = await erroresDe(CreateRolDto, datos);

    // ASSERT
    expect(errores).toEqual({});
  });

  it('D02: CreateRolDto exige nombre', async () => {
    // ACT
    const errores = await erroresDe(CreateRolDto, { descripcion: 'Sin nombre' });

    // ASSERT
    expect(errores.nombre).toEqual(
      expect.arrayContaining(['isNotEmpty', 'isString']),
    );
  });

  it('D03: CreateRolDto rechaza nombre vacio', async () => {
    // ACT
    const errores = await erroresDe(CreateRolDto, { nombre: '' });

    // ASSERT
    expect(errores.nombre).toEqual(['isNotEmpty']);
  });

  it('D04: CreateRolDto rechaza nombre de mas de 50 caracteres', async () => {
    // ARRANGE: limite 50 aceptado, 51 rechazado
    const limite = await erroresDe(CreateRolDto, { nombre: 'A'.repeat(50) });

    // ACT
    const excedido = await erroresDe(CreateRolDto, { nombre: 'A'.repeat(51) });

    // ASSERT
    expect(limite).toEqual({});
    expect(excedido.nombre).toEqual(['maxLength']);
  });

  it('D05: CreateRolDto rechaza descripcion de mas de 255 caracteres', async () => {
    // ACT
    const errores = await erroresDe(CreateRolDto, {
      nombre: 'LECTOR',
      descripcion: 'A'.repeat(256),
    });

    // ASSERT
    expect(errores).toEqual({ descripcion: ['maxLength'] });
  });

  it('D06: CreateRolDto rechaza estado que no es booleano', async () => {
    // ACT
    const errores = await erroresDe(CreateRolDto, {
      nombre: 'LECTOR',
      estado: 'activo',
    });

    // ASSERT
    expect(errores).toEqual({ estado: ['isBoolean'] });
  });

  it('D07: UpdateRolDto acepta un objeto vacio (todo opcional)', async () => {
    // ACT
    const errores = await erroresDe(UpdateRolDto, {});

    // ASSERT
    expect(errores).toEqual({});
  });

  it('D08: UpdateRolDto hereda las reglas de CreateRolDto', async () => {
    // ACT
    const errores = await erroresDe(UpdateRolDto, {
      nombre: 'A'.repeat(51),
      estado: 'activo',
    });

    // ASSERT
    expect(errores).toEqual({ nombre: ['maxLength'], estado: ['isBoolean'] });
  });

  it('D09: AsignarRolDto acepta UUIDs validos', async () => {
    // ACT
    const errores = await erroresDe(AsignarRolDto, {
      id_usuario: '33333333-3333-4333-8333-333333333333',
      id_rol: '11111111-1111-4111-8111-111111111111',
    });

    // ASSERT
    expect(errores).toEqual({});
  });

  it('D10: AsignarRolDto rechaza IDs que no son UUID o faltan', async () => {
    // ACT
    const errores = await erroresDe(AsignarRolDto, { id_usuario: '123' });

    // ASSERT
    expect(errores).toEqual({ id_usuario: ['isUuid'], id_rol: ['isUuid'] });
  });
});
