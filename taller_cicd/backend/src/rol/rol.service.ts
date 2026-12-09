import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { Rol } from './entities/rol.entity';
import { UsuarioRol } from './entities/usuario-rol.entity';

@Injectable()
export class RolService {
  constructor(
    @InjectRepository(Rol)
    private readonly rolRepository: Repository<Rol>,
    @InjectRepository(UsuarioRol)
    private readonly usuarioRolRepository: Repository<UsuarioRol>,
  ) {}

  async create(createRolDto: CreateRolDto): Promise<Rol> {
    const rol = this.rolRepository.create(createRolDto);
    return this.rolRepository.save(rol);
  }

  async findAll(): Promise<Rol[]> {
    return this.rolRepository.find();
  }

  async findOne(id: string): Promise<Rol> {
    const rol = await this.rolRepository.findOneBy({ id_rol: id });
    if (!rol) {
      throw new NotFoundException(`Rol con id ${id} no encontrado`);
    }
    return rol;
  }

  async update(id: string, updateRolDto: UpdateRolDto): Promise<Rol> {
    const rol = await this.findOne(id);
    const updated = this.rolRepository.merge(rol, updateRolDto);
    return this.rolRepository.save(updated);
  }

  async remove(id: string): Promise<void> {
    const rol = await this.findOne(id);
    await this.rolRepository.remove(rol);
  }

  async asignar(idUsuario: string, idRol: string): Promise<UsuarioRol> {
    await this.findOne(idRol);

    const existente = await this.usuarioRolRepository.findOneBy({
      id_usuario: idUsuario,
      id_rol: idRol,
    });
    if (existente) {
      return existente;
    }

    const usuarioRol = this.usuarioRolRepository.create({
      id_usuario: idUsuario,
      id_rol: idRol,
    });
    return this.usuarioRolRepository.save(usuarioRol);
  }

  async rolesDeUsuario(idUsuario: string): Promise<Rol[]> {
    const asignaciones = await this.usuarioRolRepository.find({
      where: { id_usuario: idUsuario, estado: true },
    });

    const idsRoles = asignaciones.map((asignacion) => asignacion.id_rol);
    if (idsRoles.length === 0) {
      return [];
    }

    return this.rolRepository.find({
      where: { id_rol: In(idsRoles), estado: true },
    });
  }
}
