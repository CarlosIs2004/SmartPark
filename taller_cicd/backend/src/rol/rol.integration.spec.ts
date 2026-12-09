import {
  describe,
  beforeAll,
  beforeEach,
  afterAll,
  it,
  expect,
} from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RolService } from './rol.service';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';
import { CreateRolDto } from './dto/create-rol.dto';

describe('RolService - Integracion', () => {
  let modulo: TestingModule;
  let service: RolService;
  let repo: Repository<Rol>;
  let usuarioRolRepo: Repository<UsuarioRol>;

  // Datos de prueba
  const ejemplo = (): CreateRolDto => ({
    nombre: 'ADMINISTRADOR',
    descripcion: 'Acceso total al sistema',
    estado: true,
  });
  const idUsuario = '33333333-3333-4333-8333-333333333333';

  // Configuracion del entorno de pruebas
  beforeAll(async () => {
    const password = process.env.DB_TEST_PASSWORD;

    if (!password) {
      throw new Error('Falta DB_TEST_PASSWORD');
    }

    modulo = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: '127.0.0.1',
          port: 5435,
          username: 'biblioteca_test',
          password,
          database: 'biblioteca_test_db',
          entities: [Rol, UsuarioRol],
          synchronize: true,
          retryAttempts: 1,
        }),
        TypeOrmModule.forFeature([Rol, UsuarioRol]),
      ],
      providers: [RolService],
    }).compile();

    service = modulo.get<RolService>(RolService);
    repo = modulo.get<Repository<Rol>>(getRepositoryToken(Rol));
    usuarioRolRepo = modulo.get<Repository<UsuarioRol>>(
      getRepositoryToken(UsuarioRol),
    );
  }, 30000);

  // Limpiar las tablas antes de cada caso
  beforeEach(async () => {
    await usuarioRolRepo.clear();
    await repo.clear();
  });

  // Cerrar la conexion
  afterAll(async () => {
    if (modulo) {
      await modulo.close();
    }
  });

  // I01: Escenario positivo
  it('I01: guarda rol en PostgreSQL', async () => {
    const dto = ejemplo();
    const resultado = await service.create(dto);
    const guardado = await repo.findOneBy({ id_rol: resultado.id_rol });

    expect(resultado.id_rol).toBeDefined();
    expect(guardado).toMatchObject(dto);
    expect(await repo.count()).toBe(1);
  });

  // I02: Escenario negativo
  it('I02: rechaza nombre duplicado sin guardar', async () => {
    await service.create(ejemplo());

    await expect(
      service.create({ nombre: 'ADMINISTRADOR', descripcion: 'Otro' }),
    ).rejects.toThrow(ConflictException);

    expect(await repo.count()).toBe(1);
  });

  it('I03: rechaza actualizar al nombre de otro rol', async () => {
    await service.create(ejemplo());
    const lector = await service.create({ nombre: 'LECTOR' });

    await expect(
      service.update(lector.id_rol, { nombre: 'ADMINISTRADOR' }),
    ).rejects.toThrow(ConflictException);

    const sinCambios = await repo.findOneBy({ id_rol: lector.id_rol });
    expect(sinCambios?.nombre).toBe('LECTOR');
  });

  it('I04: remove desactiva el rol sin borrarlo', async () => {
    const creado = await service.create(ejemplo());

    await service.remove(creado.id_rol);

    const guardado = await repo.findOneBy({ id_rol: creado.id_rol });
    expect(guardado?.estado).toBe(false);
    expect(await repo.count()).toBe(1);
  });

  it('I05: asigna un rol una sola vez y lo devuelve en rolesDeUsuario', async () => {
    const creado = await service.create(ejemplo());

    await service.asignar(idUsuario, creado.id_rol);
    await service.asignar(idUsuario, creado.id_rol);
    const roles = await service.rolesDeUsuario(idUsuario);

    expect(await usuarioRolRepo.count()).toBe(1);
    expect(roles.map((r) => r.nombre)).toEqual(['ADMINISTRADOR']);
  });

  it('I06: rolesDeUsuario excluye roles desactivados', async () => {
    const creado = await service.create(ejemplo());
    await service.asignar(idUsuario, creado.id_rol);

    await service.remove(creado.id_rol);
    const roles = await service.rolesDeUsuario(idUsuario);

    expect(roles).toEqual([]);
  });
});
