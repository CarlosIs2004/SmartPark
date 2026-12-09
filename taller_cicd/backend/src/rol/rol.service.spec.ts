import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { CreateRolDto } from './dto/create-rol.dto';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { RolService } from './rol.service';

describe('RolService', () => {
  let service: RolService;
  let rolRepo: Record<string, jest.Mock>;
  let usuarioRolRepo: Record<string, jest.Mock>;

  const rol: Rol = {
    id_rol: '11111111-1111-1111-1111-111111111111',
    nombre: 'ADMINISTRADOR',
    descripcion: 'Acceso total',
    estado: true,
  };

  beforeEach(async () => {
    rolRepo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
      merge: jest.fn(),
      remove: jest.fn(),
    };
    usuarioRolRepo = {
      find: jest.fn(),
      findOneBy: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolService,
        { provide: getRepositoryToken(Rol), useValue: rolRepo },
        { provide: getRepositoryToken(UsuarioRol), useValue: usuarioRolRepo },
      ],
    }).compile();

    service = module.get<RolService>(RolService);
  });

  it('R01: crea y guarda un rol', async () => {
    const dto: CreateRolDto = {
      nombre: 'ADMINISTRADOR',
      descripcion: 'Acceso total',
    };
    rolRepo.findOneBy.mockResolvedValue(null);
    rolRepo.create.mockReturnValue(rol);
    rolRepo.save.mockResolvedValue(rol);

    const result = await service.create(dto);

    expect(rolRepo.findOneBy).toHaveBeenCalledWith({ nombre: dto.nombre });
    expect(rolRepo.create).toHaveBeenCalledWith(dto);
    expect(rolRepo.save).toHaveBeenCalledWith(rol);
    expect(result).toEqual(rol);
  });

  it('R02: lista los roles', async () => {
    rolRepo.find.mockResolvedValue([rol]);

    const result = await service.findAll();

    expect(rolRepo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([rol]);
  });

  it('R03: devuelve el rol cuando el ID existe', async () => {
    rolRepo.findOneBy.mockResolvedValue(rol);

    const result = await service.findOne(rol.id_rol);

    expect(rolRepo.findOneBy).toHaveBeenCalledWith({ id_rol: rol.id_rol });
    expect(result).toEqual(rol);
  });

  it('R04: rechaza un ID que no existe', async () => {
    const idInexistente = '00000000-0000-0000-0000-000000000000';
    rolRepo.findOneBy.mockResolvedValue(null);

    await expect(service.findOne(idInexistente)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('R05: actualiza un rol existente', async () => {
    const actualizado: Rol = { ...rol, descripcion: 'Administrador' };
    rolRepo.findOneBy.mockResolvedValue(rol);
    rolRepo.merge.mockReturnValue(actualizado);
    rolRepo.save.mockResolvedValue(actualizado);

    const result = await service.update(rol.id_rol, {
      descripcion: 'Administrador',
    });

    expect(rolRepo.merge).toHaveBeenCalledWith(rol, {
      descripcion: 'Administrador',
    });
    expect(result).toEqual(actualizado);
  });

  it('R06: desactiva un rol existente en lugar de borrarlo', async () => {
    rolRepo.findOneBy.mockResolvedValue({ ...rol });
    rolRepo.save.mockResolvedValue({ ...rol, estado: false });

    const result = await service.remove(rol.id_rol);

    expect(rolRepo.save).toHaveBeenCalledWith({ ...rol, estado: false });
    expect(rolRepo.remove).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('R11: rechaza crear un rol con nombre duplicado', async () => {
    rolRepo.findOneBy.mockResolvedValue(rol);

    await expect(
      service.create({ nombre: 'ADMINISTRADOR' }),
    ).rejects.toThrow(ConflictException);
    expect(rolRepo.save).not.toHaveBeenCalled();
  });

  it('R12: rechaza actualizar a un nombre que usa otro rol', async () => {
    const otro: Rol = {
      ...rol,
      id_rol: '44444444-4444-4444-4444-444444444444',
      nombre: 'LECTOR',
    };
    rolRepo.findOneBy
      .mockResolvedValueOnce(rol)
      .mockResolvedValueOnce(otro);

    await expect(
      service.update(rol.id_rol, { nombre: 'LECTOR' }),
    ).rejects.toThrow(ConflictException);
    expect(rolRepo.save).not.toHaveBeenCalled();
  });

  it('R13: permite actualizar manteniendo el mismo nombre', async () => {
    rolRepo.findOneBy.mockResolvedValue(rol);
    rolRepo.merge.mockReturnValue(rol);
    rolRepo.save.mockResolvedValue(rol);

    const result = await service.update(rol.id_rol, {
      nombre: 'ADMINISTRADOR',
    });

    expect(rolRepo.findOneBy).toHaveBeenCalledTimes(1);
    expect(result).toEqual(rol);
  });

  it('R14: rechaza asignar un rol a un usuario inexistente', async () => {
    const fkError = new QueryFailedError('INSERT', [], {
      code: '23503',
    } as unknown as Error);
    rolRepo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue({});
    usuarioRolRepo.save.mockRejectedValue(fkError);

    await expect(
      service.asignar('55555555-5555-5555-5555-555555555555', rol.id_rol),
    ).rejects.toThrow(NotFoundException);
  });

  it('R15: propaga otros errores de base de datos al asignar', async () => {
    const dbError = new Error('conexion perdida');
    rolRepo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue({});
    usuarioRolRepo.save.mockRejectedValue(dbError);

    await expect(
      service.asignar('55555555-5555-5555-5555-555555555555', rol.id_rol),
    ).rejects.toBe(dbError);
  });

  it('R07: asigna un rol nuevo a un usuario', async () => {
    const asignacion: UsuarioRol = {
      id_usuario_rol: '22222222-2222-2222-2222-222222222222',
      id_usuario: '33333333-3333-3333-3333-333333333333',
      id_rol: rol.id_rol,
      fecha_asignacion: new Date(),
      estado: true,
    };
    rolRepo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue(asignacion);
    usuarioRolRepo.save.mockResolvedValue(asignacion);

    const result = await service.asignar(
      asignacion.id_usuario,
      asignacion.id_rol,
    );

    expect(usuarioRolRepo.create).toHaveBeenCalledWith({
      id_usuario: asignacion.id_usuario,
      id_rol: asignacion.id_rol,
    });
    expect(result).toEqual(asignacion);
  });

  it('R08: no duplica una asignación existente', async () => {
    const asignacion: UsuarioRol = {
      id_usuario_rol: '22222222-2222-2222-2222-222222222222',
      id_usuario: '33333333-3333-3333-3333-333333333333',
      id_rol: rol.id_rol,
      fecha_asignacion: new Date(),
      estado: true,
    };
    rolRepo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(asignacion);

    const result = await service.asignar(
      asignacion.id_usuario,
      asignacion.id_rol,
    );

    expect(usuarioRolRepo.create).not.toHaveBeenCalled();
    expect(usuarioRolRepo.save).not.toHaveBeenCalled();
    expect(result).toEqual(asignacion);
  });

  it('R09: devuelve los roles de un usuario', async () => {
    const idUsuario = '33333333-3333-3333-3333-333333333333';
    usuarioRolRepo.find.mockResolvedValue([
      { id_rol: rol.id_rol, id_usuario: idUsuario, estado: true },
    ]);
    rolRepo.find.mockResolvedValue([rol]);

    const result = await service.rolesDeUsuario(idUsuario);

    expect(usuarioRolRepo.find).toHaveBeenCalledWith({
      where: { id_usuario: idUsuario, estado: true },
    });
    expect(result).toEqual([rol]);
  });

  it('R10: devuelve arreglo vacío si el usuario no tiene roles', async () => {
    usuarioRolRepo.find.mockResolvedValue([]);

    const result = await service.rolesDeUsuario(
      '33333333-3333-3333-3333-333333333333',
    );

    expect(rolRepo.find).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });
});
