import {  describe,  beforeAll,  beforeEach,  afterAll,  it,  expect,} from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PersonaService } from './persona.service';
import { Persona } from './entities/persona.entity';
import { CreatePersonaDto } from './dto/create-persona.dto';

describe('PersonaService - Integracion', () => {
  let modulo: TestingModule;
  let service: PersonaService;
  let repo: Repository<Persona>;

  // Datos de prueba
  const ejemplo = (): CreatePersonaDto => ({
    nombres: 'Ana',
    apellidos: 'Perez',
    identificacion: '1712345678',
    correo: 'ana@example.com',
    telefono: '0991234567',
    estado: true,
  });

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
          entities: [Persona],
          synchronize: true,
          retryAttempts: 1,
        }),
        TypeOrmModule.forFeature([Persona]),
      ],
      providers: [PersonaService],
    }).compile();

    service = modulo.get<PersonaService>(PersonaService);
    repo = modulo.get<Repository<Persona>>(getRepositoryToken(Persona),);
  }, 30000);

  // Limpiar la tabla antes de cada caso
  beforeEach(async () => {
    await repo.clear();
  });

  // Cerrar la conexion
  afterAll(async () => {
    if (modulo) {
      await modulo.close();
    }
  });

  // I01: Escenario positivo
  it('I01: guarda persona en PostgreSQL', async () => {
    const dto = ejemplo();
    const resultado = await service.create(dto);
    const guardado = await repo.findOneBy({
      id_persona: resultado.id_persona,
    });

    expect(resultado.id_persona).toBeDefined();
    expect(guardado).not.toBeNull();
    expect(guardado).toMatchObject(dto);
    expect(await repo.count()).toBe(1);
  });

  // I02: Escenario negativo
  it('I02: error por identificacion duplicada', async () => {
    const dto = ejemplo();

    await service.create(dto);

    const duplicado = {
      ...dto,
      nombres: 'Maria',
      correo: 'maria@example.com',
    };

    await expect(
      service.create(duplicado),
    ).rejects.toMatchObject({
      driverError: {
        code: '23505',
      },
    });

    expect(await repo.count()).toBe(1);
  });
});