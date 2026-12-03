import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Persona } from './entities/persona.entity';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { UpdatePersonaDto } from './dto/update-persona.dto';
import { PersonaService } from './persona.service';

describe('PersonaService', () => {
  let service: PersonaService;
  let repo: {
       create: jest.Mock<(dto: CreatePersonaDto) => Persona>;
       save: jest.Mock<(p: Persona) => Promise<Persona>>;
       find: jest.Mock<() => Promise<Persona[]>>;
       findOneBy: jest.Mock<(where: object) => Promise<Persona | null>>;
       merge: jest.Mock<(p: Persona, dto: object) => Persona>;
       remove: jest.Mock<(p: Persona) => Promise<Persona>>;
     };
  const persona: Persona = {
    id_persona: '550e8400-e29b-41d4-a716-446655440000',
    nombres: 'Ana',
    apellidos: 'Pérez',
    identificacion: '1712345678',
    correo: 'ana@example.com',
    telefono: '0999999999',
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
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PersonaService,
        { provide: getRepositoryToken(Persona), useValue: repo },
      ],
    }).compile();

    service = module.get<PersonaService>(PersonaService);
  });

 
  it('C01: crear y guardar una persona', async () =>{
    // ARRANG
    const dto: CreatePersonaDto = {
      nombres: 'Ana',
      apellidos: 'Pérez',
      identificacion: '1712345678',
      correo: 'ana@example.com',
      telefono: '0999999999',      
    };
    repo.create.mockReturnValue(persona);
    repo.save.mockResolvedValue(persona);

    // ACT: ejecutar el método que se prueba
    const result = await service.create(dto);
    
    // ASSERT: verificar el comportamiento
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(repo.save).toHaveBeenCalledWith(persona);
    expect(result).toEqual(persona);
  });

  it('C02: propaga el error cuando save falla', async () => {
    // ARRANGE: la "base" rechaza el guardado (ej. identificación duplicada)
    const dto: CreatePersonaDto = {
      nombres: 'Ana',
      apellidos: 'Pérez',
      identificacion: '1712345678',
      correo: 'ana@example.com',
    };
    repo.create.mockReturnValue(persona);
    repo.save.mockRejectedValue(new Error('duplicate key'));

    // ACT + ASSERT: la Promise debe rechazarse con el mismo error
    await expect(service.create(dto)).rejects.toThrow('duplicate key');
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(repo.save).toHaveBeenCalledWith(persona);
  });

  it('C03: devuelve la lista de personas', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([persona]);

    // ACT
    const result = await service.findAll();

    // ASSERT
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual([persona]);
  });

  it('C04: devuelve un arreglo vacío cuando no hay registros', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([]);

    // ACT
    const result = await service.findAll();

    // ASSERT 
    //Modificación para error
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(result).toEqual(['valor incorrecto']);
  });

  it('C05: devuelve la persona cuando el ID existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(persona);

    // ACT
    const result = await service.findOne(persona.id_persona);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({
      id_persona: persona.id_persona,
    });
    expect(result).toEqual(persona);
  });

it('C06: rechaza un ID que no existe', async () => {
   // ARRANGE: la "base" no encuentra nada
   const idInexistente = '00000000-0000-0000-0000-000000000000';
   repo.findOneBy.mockResolvedValue(null);

  // ACT + ASSERT: la Promise debe rechazarse con NotFoundException
  await expect(service.findOne(idInexistente)).rejects.toThrow( NotFoundException,);
  expect(repo.findOneBy).toHaveBeenCalledWith({ id_persona: idInexistente });
});

  it('C07: actualiza una persona existente', async () => {
    // ARRANGE
    const dto: UpdatePersonaDto = { telefono: '0988888888' };
    const actualizada: Persona = { ...persona, telefono: '0988888888' };
    repo.findOneBy.mockResolvedValue(persona);
    repo.merge.mockReturnValue(actualizada);
    repo.save.mockResolvedValue(actualizada);

    // ACT
    const result = await service.update(persona.id_persona, dto);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({
      id_persona: persona.id_persona,
    });
    expect(repo.merge).toHaveBeenCalledWith(persona, dto);
    expect(repo.save).toHaveBeenCalledWith(actualizada);
    expect(result).toEqual(actualizada);
  });

  it('C08: no actualiza cuando el ID no existe', async () => {
    // ARRANGE
    const idInexistente = '00000000-0000-0000-0000-000000000000';
    const dto: UpdatePersonaDto = { telefono: '0988888888' };
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza y nunca llega a merge ni save
    await expect(service.update(idInexistente, dto)).rejects.toThrow(
      NotFoundException,
    );
    expect(repo.merge).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('C09: elimina una persona existente', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(persona);
    repo.remove.mockResolvedValue(persona);

    // ACT
    const result = await service.remove(persona.id_persona);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({
      id_persona: persona.id_persona,
    });
    expect(repo.remove).toHaveBeenCalledWith(persona);
    expect(result).toBeUndefined();
  });

  it('C10: no elimina cuando el ID no existe', async () => {
    // ARRANGE
    const idInexistente = '00000000-0000-0000-0000-000000000000';
    repo.findOneBy.mockResolvedValue(null);

    // ACT + ASSERT: se rechaza con el mensaje exacto y nunca llama a remove
    await expect(service.remove(idInexistente)).rejects.toThrow(
      `Persona con id ${idInexistente} no encontrada`,
    );
    expect(repo.remove).not.toHaveBeenCalled();
  });
});
