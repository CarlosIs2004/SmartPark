import { jest, describe, it, expect } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

const contexto = (user?: { roles?: string[] }): ExecutionContext =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

const reflectorDe = (roles: string[] | undefined): Reflector =>
  ({
    getAllAndOverride: jest.fn(() => roles),
  }) as unknown as Reflector;

describe('RolesGuard', () => {
  it('G01: permite cuando no hay roles declarados', () => {
    const guard = new RolesGuard(reflectorDe(undefined));

    expect(guard.canActivate(contexto())).toBe(true);
  });

  it('G02: permite cuando el usuario tiene un rol permitido', () => {
    const guard = new RolesGuard(reflectorDe(['ADMINISTRADOR']));

    expect(
      guard.canActivate(contexto({ roles: ['ADMINISTRADOR'] })),
    ).toBe(true);
  });

  it('G03: niega cuando el usuario no tiene el rol requerido', () => {
    const guard = new RolesGuard(reflectorDe(['ADMINISTRADOR']));

    expect(() =>
      guard.canActivate(contexto({ roles: ['LECTOR'] })),
    ).toThrow(ForbiddenException);
  });

  it('G04: niega cuando no hay usuario autenticado', () => {
    const guard = new RolesGuard(reflectorDe(['ADMINISTRADOR']));

    expect(() => guard.canActivate(contexto())).toThrow(ForbiddenException);
  });
});
