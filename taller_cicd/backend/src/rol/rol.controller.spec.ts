import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { RolController } from './rol.controller';
import { RolService } from './rol.service';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { AsignarRolDto } from './dto/asignar-rol.dto';

describe('RolController', () => {
  let controller: RolController;
  let service: {
    create: jest.Mock<(dto: CreateRolDto) => Promise<Rol>>;
    findAll: jest.Mock<() => Promise<Rol[]>>;
    findOne: jest.Mock<(id: string) => Promise<Rol>>;
    update: jest.Mock<(id: string, dto: UpdateRolDto) => Promise<Rol>>;
    remove: jest.Mock<(id: string) => Promise<void>>;
    asignar: jest.Mock<
      (idUsuario: string, idRol: string) => Promise<UsuarioRol>
    >;
    rolesDeUsuario: jest.Mock<(idUsuario: string) => Promise<Rol[]>>;
  };
  const rol: Rol = {
    id_rol: '11111111-1111-1111-1111-111111111111',
    nombre: 'ADMINISTRADOR',
    descripcion: 'Acceso total al sistema',
    estado: true,
  };
  const idUsuario = '33333333-3333-3333-3333-333333333333';

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      asignar: jest.fn(),
      rolesDeUsuario: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RolController],
      providers: [{ provide: RolService, useValue: service }],
    }).compile();

    controller = module.get<RolController>(RolController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('RC01: create delega en el servicio', async () => {
    // ARRANGE
    const dto: CreateRolDto = { nombre: 'ADMINISTRADOR' };
    service.create.mockResolvedValue(rol);

    // ACT
    const result = await controller.create(dto);

    // ASSERT
    expect(service.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual(rol);
  });

  it('RC02: findAll delega en el servicio', async () => {
    // ARRANGE
    service.findAll.mockResolvedValue([rol]);

    // ACT
    const result = await controller.findAll();

    // ASSERT
    expect(service.findAll).toHaveBeenCalledTimes(1);
    expect(result).toEqual([rol]);
  });

  it('RC03: findOne delega en el servicio con el ID', async () => {
    // ARRANGE
    service.findOne.mockResolvedValue(rol);

    // ACT
    const result = await controller.findOne(rol.id_rol);

    // ASSERT
    expect(service.findOne).toHaveBeenCalledWith(rol.id_rol);
    expect(result).toEqual(rol);
  });

  it('RC04: update delega en el servicio con el ID y el DTO', async () => {
    // ARRANGE
    const dto: UpdateRolDto = { descripcion: 'Administrador general' };
    const actualizado: Rol = Object.assign(new Rol(), rol, dto);
    service.update.mockResolvedValue(actualizado);

    // ACT
    const result = await controller.update(rol.id_rol, dto);

    // ASSERT
    expect(service.update).toHaveBeenCalledWith(rol.id_rol, dto);
    expect(result).toEqual(actualizado);
  });

  it('RC05: remove delega en el servicio con el ID', async () => {
    // ARRANGE
    service.remove.mockResolvedValue(undefined);

    // ACT
    const result = await controller.remove(rol.id_rol);

    // ASSERT
    expect(service.remove).toHaveBeenCalledWith(rol.id_rol);
    expect(result).toBeUndefined();
  });

  it('RC06: asignar pasa id_usuario e id_rol al servicio', async () => {
    // ARRANGE
    const dto: AsignarRolDto = { id_usuario: idUsuario, id_rol: rol.id_rol };
    const asignacion: UsuarioRol = {
      id_usuario_rol: '22222222-2222-2222-2222-222222222222',
      id_usuario: idUsuario,
      id_rol: rol.id_rol,
      fecha_asignacion: new Date('2026-12-01T00:00:00Z'),
      estado: true,
    };
    service.asignar.mockResolvedValue(asignacion);

    // ACT
    const result = await controller.asignar(dto);

    // ASSERT
    expect(service.asignar).toHaveBeenCalledWith(idUsuario, rol.id_rol);
    expect(result).toEqual(asignacion);
  });

  it('RC07: rolesDeUsuario delega en el servicio con el ID de usuario', async () => {
    // ARRANGE
    service.rolesDeUsuario.mockResolvedValue([rol]);

    // ACT
    const result = await controller.rolesDeUsuario(idUsuario);

    // ASSERT
    expect(service.rolesDeUsuario).toHaveBeenCalledWith(idUsuario);
    expect(result).toEqual([rol]);
  });
});
