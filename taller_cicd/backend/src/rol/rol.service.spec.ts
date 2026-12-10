import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { RolService } from './rol.service';

describe('RolService', () => {
  let service: RolService;
  let repo: {
    create: jest.Mock<(dto: CreateRolDto) => Rol>;
    save: jest.Mock<(r: Rol) => Promise<Rol>>;
    find: jest.Mock<(options?: object) => Promise<Rol[]>>;
    findOneBy: jest.Mock<(where: object) => Promise<Rol | null>>;
    merge: jest.Mock<(r: Rol, dto: object) => Rol>;
    remove: jest.Mock<(r: Rol) => Promise<Rol>>;
  };
  let usuarioRolRepo: {
    create: jest.Mock<(data: object) => UsuarioRol>;
    save: jest.Mock<(ur: UsuarioRol) => Promise<UsuarioRol>>;
    find: jest.Mock<(options: object) => Promise<UsuarioRol[]>>;
    findOneBy: jest.Mock<(where: object) => Promise<UsuarioRol | null>>;
  };
  const rol: Rol = {
    id_rol: '11111111-1111-1111-1111-111111111111',
    nombre: 'ADMINISTRADOR',
    descripcion: 'Acceso total al sistema',
    estado: true,
  };
  const idUsuario = '33333333-3333-3333-3333-333333333333';
  const idInexistente = '00000000-0000-0000-0000-000000000000';
  const asignacion: UsuarioRol = {
    id_usuario_rol: '22222222-2222-2222-2222-222222222222',
    id_usuario: idUsuario,
    id_rol: rol.id_rol,
    fecha_asignacion: new Date('2026-12-01T00:00:00Z'),
    estado: true,
  };

  beforeEach(async () => {
    repo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
      merge: jest.fn(),
      remove: jest.fn(),
    };
    usuarioRolRepo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolService,
        { provide: getRepositoryToken(Rol), useValue: repo },
        { provide: getRepositoryToken(UsuarioRol), useValue: usuarioRolRepo },
      ],
    }).compile();

    service = module.get<RolService>(RolService);
  });

  it('R01: crear y guardar un rol', async () => {
    // ARRANGE
    const dto: CreateRolDto = {
      nombre: 'ADMINISTRADOR',
      descripcion: 'Acceso total al sistema',
    };
    repo.findOneBy.mockResolvedValue(null);
    repo.create.mockReturnValue(rol);
    repo.save.mockResolvedValue(rol);

    // ACT: ejecutar el método que se prueba
    const result = await service.create(dto);

    // ASSERT: verificar el comportamiento
    expect(repo.findOneBy).toHaveBeenCalledWith({ nombre: dto.nombre });
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(repo.save).toHaveBeenCalledWith(rol);
    expect(result).toEqual(rol);
  });

  it('R02: rechaza crear un rol con nombre duplicado', async () => {
    // ARRANGE: la "base" ya tiene un rol con ese nombre
    const dto: CreateRolDto = { nombre: 'ADMINISTRADOR' };
    repo.findOneBy.mockResolvedValue(rol);

    // ACT + ASSERT: se rechaza con 409 y nunca llega a create ni save
    await expect(service.create(dto)).rejects.toThrow(ConflictException);
    await expect(service.create(dto)).rejects.toThrow(
      'Ya existe un rol con nombre ADMINISTRADOR',
    );
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('R03: propaga el error cuando save falla', async () => {
    // ARRANGE: la "base" rechaza el guardado
    const dto: CreateRolDto = { nombre: 'LECTOR' };
    repo.findOneBy.mockResolvedValue(null);
    repo.create.mockReturnValue(rol);
    repo.save.mockRejectedValue(new Error('connection lost'));

    // ACT + ASSERT: la Promise debe rechazarse con el mismo error
    await expect(service.create(dto)).rejects.toThrow('connection lost');
    expect(repo.save).toHaveBeenCalledWith(rol);
  });

  it('R04: devuelve la lista de roles', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([rol]);

    // ACT
    const result = await service.findAll();

    // ASSERT
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([rol]);
  });

  it('R05: devuelve un arreglo vacío cuando no hay registros', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([]);

    // ACT
    const result = await service.findAll();

    // ASSERT
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([]);
  });

  it('R06: devuelve el rol cuando el ID existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(rol);

    // ACT
    const result = await service.findOne(rol.id_rol);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: rol.id_rol });
    expect(result).toEqual(rol);
  });

  it('R07: rechaza un ID que no existe', async () => {
    // ARRANGE: la "base" no encuentra nada
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza con NotFoundException y el mensaje exacto
    await expect(service.findOne(idInexistente)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.findOne(idInexistente)).rejects.toThrow(
      `Rol con id ${idInexistente} no encontrado`,
    );
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: idInexistente });
  });

  it('R08: actualiza un rol existente', async () => {
    // ARRANGE
    const dto: UpdateRolDto = { descripcion: 'Administrador general' };
    const actualizado: Rol = Object.assign(new Rol(), rol, {
      descripcion: 'Administrador general',
    });
    repo.findOneBy.mockResolvedValue(rol);
    repo.merge.mockReturnValue(actualizado);
    repo.save.mockResolvedValue(actualizado);

    // ACT
    const result = await service.update(rol.id_rol, dto);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: rol.id_rol });
    expect(repo.merge).toHaveBeenCalledWith(rol, dto);
    expect(repo.save).toHaveBeenCalledWith(actualizado);
    expect(result).toEqual(actualizado);
  });

  it('R09: no actualiza cuando el ID no existe', async () => {
    // ARRANGE
    const dto: UpdateRolDto = { descripcion: 'Administrador general' };
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza y nunca llega a merge ni save
    await expect(service.update(idInexistente, dto)).rejects.toThrow(
      NotFoundException,
    );
    expect(repo.merge).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('R10: no actualiza a un nombre que ya usa otro rol', async () => {
    // ARRANGE: primero encuentra el rol, luego otro rol con el nombre nuevo
    const dto: UpdateRolDto = { nombre: 'LECTOR' };
    const otro: Rol = Object.assign(new Rol(), rol, {
      id_rol: '44444444-4444-4444-4444-444444444444',
      nombre: 'LECTOR',
    });
    repo.findOneBy.mockResolvedValueOnce(rol).mockResolvedValueOnce(otro);

    // ACT + ASSERT: se rechaza con 409 y nunca llega a merge ni save
    await expect(service.update(rol.id_rol, dto)).rejects.toThrow(
      ConflictException,
    );
    expect(repo.findOneBy).toHaveBeenLastCalledWith({ nombre: 'LECTOR' });
    expect(repo.merge).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('R11: permite actualizar manteniendo el mismo nombre', async () => {
    // ARRANGE
    const dto: UpdateRolDto = { nombre: 'ADMINISTRADOR' };
    repo.findOneBy.mockResolvedValue(rol);
    repo.merge.mockReturnValue(rol);
    repo.save.mockResolvedValue(rol);

    // ACT
    const result = await service.update(rol.id_rol, dto);

    // ASSERT: no busca duplicados porque el nombre no cambia
    expect(repo.findOneBy).toHaveBeenCalledTimes(1);
    expect(repo.save).toHaveBeenCalledWith(rol);
    expect(result).toEqual(rol);
  });

  it('R12: desactiva un rol existente en lugar de borrarlo', async () => {
    // ARRANGE: copia propia porque remove() modifica el estado
    const activo: Rol = Object.assign(new Rol(), rol);
    const inactivo: Rol = Object.assign(new Rol(), rol, { estado: false });
    repo.findOneBy.mockResolvedValue(activo);
    repo.save.mockResolvedValue(inactivo);

    // ACT
    const result = await service.remove(rol.id_rol);

    // ASSERT: borrado lógico, nunca llama a remove
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: rol.id_rol });
    expect(repo.save).toHaveBeenCalledWith(inactivo);
    expect(repo.remove).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('R13: no elimina cuando el ID no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza con el mensaje exacto y nunca guarda
    await expect(service.remove(idInexistente)).rejects.toThrow(
      `Rol con id ${idInexistente} no encontrado`,
    );
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('R14: asigna un rol nuevo a un usuario', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue(asignacion);
    usuarioRolRepo.save.mockResolvedValue(asignacion);

    // ACT
    const result = await service.asignar(idUsuario, rol.id_rol);

    // ASSERT
    expect(usuarioRolRepo.create).toHaveBeenCalledWith({
      id_usuario: idUsuario,
      id_rol: rol.id_rol,
    });
    expect(usuarioRolRepo.save).toHaveBeenCalledWith(asignacion);
    expect(result).toEqual(asignacion);
  });

  it('R15: no duplica una asignación existente', async () => {
    // ARRANGE: el usuario ya tiene el rol
    repo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(asignacion);

    // ACT
    const result = await service.asignar(idUsuario, rol.id_rol);

    // ASSERT: devuelve la existente sin crear ni guardar
    expect(usuarioRolRepo.create).not.toHaveBeenCalled();
    expect(usuarioRolRepo.save).not.toHaveBeenCalled();
    expect(result).toEqual(asignacion);
  });

  it('R16: no asigna un rol que no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza antes de tocar usuario_rol
    await expect(service.asignar(idUsuario, idInexistente)).rejects.toThrow(
      NotFoundException,
    );
    expect(usuarioRolRepo.findOneBy).not.toHaveBeenCalled();
    expect(usuarioRolRepo.save).not.toHaveBeenCalled();
  });

  it('R17: no asigna un rol a un usuario que no existe', async () => {
    // ARRANGE: la "base" rechaza la FK de usuario (código 23503)
    const fkError = new QueryFailedError('INSERT', [], {
      code: '23503',
    } as unknown as Error);
    repo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue(asignacion);
    usuarioRolRepo.save.mockRejectedValue(fkError);

    // ACT + ASSERT: se traduce a 404 con el mensaje exacto
    await expect(service.asignar(idInexistente, rol.id_rol)).rejects.toThrow(
      `Usuario con id ${idInexistente} no encontrado`,
    );
  });

  it('R18: propaga otros errores de base de datos al asignar', async () => {
    // ARRANGE
    const dbError = new Error('connection lost');
    repo.findOneBy.mockResolvedValue(rol);
    usuarioRolRepo.findOneBy.mockResolvedValue(null);
    usuarioRolRepo.create.mockReturnValue(asignacion);
    usuarioRolRepo.save.mockRejectedValue(dbError);

    // ACT + ASSERT: la Promise se rechaza con el mismo error
    await expect(service.asignar(idUsuario, rol.id_rol)).rejects.toBe(dbError);
  });

  it('R19: devuelve los roles activos de un usuario', async () => {
    // ARRANGE
    usuarioRolRepo.find.mockResolvedValue([asignacion]);
    repo.find.mockResolvedValue([rol]);

    // ACT
    const result = await service.rolesDeUsuario(idUsuario);

    // ASSERT
    expect(usuarioRolRepo.find).toHaveBeenCalledWith({
      where: { id_usuario: idUsuario, estado: true },
    });
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([rol]);
  });

  it('R20: devuelve un arreglo vacío si el usuario no tiene roles', async () => {
    // ARRANGE
    usuarioRolRepo.find.mockResolvedValue([]);

    // ACT
    const result = await service.rolesDeUsuario(idUsuario);

    // ASSERT: no consulta la tabla rol
    expect(repo.find).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });
});
