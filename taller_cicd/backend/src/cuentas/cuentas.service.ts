import { ConflictException, Injectable, InternalServerErrorException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { Usuario } from '../auth/entities/usuario.entity';
import { Persona } from '../persona/entities/persona.entity';
import { UsuarioRol } from '../rol/entities/usuario-rol.entity';
import { CrearConductorDto, CrearCuentaDto } from './dto/crear-cuenta.dto';
import { registrarAccion } from './registro-cuenta';

@Injectable()
export class CuentasService {
  constructor(
    private readonly db: DataSource,
    private readonly auth: AuthService,
  ) {}

  /** The account stays pending until its holder defines the password with the code. */
  async crear(dto: CrearCuentaDto & Partial<CrearConductorDto>, rol: 'ADMINISTRADOR' | 'LECTOR', id_autor: string) {
    // Nobody knows this password, so nobody can sign in before the activation.
    const password_hash = await hash(randomBytes(32).toString('hex'), 12);
    let creada: { id_usuario: string; codigo: string };
    try {
      creada = await this.db.transaction(async (manager) => {
        if (await manager.existsBy(Usuario, { username: dto.username })) {
          throw new ConflictException('Nombre de usuario no disponible');
        }
        if (dto.identificacion && await manager.existsBy(Persona, { identificacion: dto.identificacion })) {
          throw new ConflictException('Identificación ya registrada');
        }
        const roles: Array<{ id_rol: string }> = await manager.query(
          'SELECT id_rol FROM rol WHERE nombre = $1 AND estado = TRUE', [rol],
        );
        if (!roles.length) throw new InternalServerErrorException(`Falta el rol ${rol}`);
        const persona = await manager.save(Persona, manager.create(Persona, {
          nombres: dto.nombres.trim(), apellidos: dto.apellidos.trim(), correo: dto.correo,
          // The column is required and unique, but RF-24 does not ask for this data.
          identificacion: dto.identificacion ?? `CTA-${randomUUID().slice(-12)}`,
          telefono: dto.telefono ?? null, estado: true,
        }));
        const usuario = await manager.save(Usuario, manager.create(Usuario, {
          id_persona: persona.id_persona, username: dto.username, password_hash,
          estado: true, correo_verificado: false,
        }));
        await manager.save(UsuarioRol, manager.create(UsuarioRol, {
          id_usuario: usuario.id_usuario, id_rol: roles[0].id_rol, estado: true,
        }));
        const codigo = await this.auth.nuevoCodigo(manager, usuario.id_usuario);
        await registrarAccion(manager, 'CUENTA_CREADA', id_autor, usuario.id_usuario);
        return { id_usuario: usuario.id_usuario, codigo };
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Identificación o usuario ya registrado');
      }
      throw error;
    }
    const correo_enviado = await this.auth.enviarCodigo(dto.correo, dto.username, creada.codigo);
    return {
      id_usuario: creada.id_usuario, username: dto.username, estado: 'PENDIENTE', correo_enviado,
    };
  }

  /** Attendant accounts only: disabling a monthly driver is not part of RF-24. */
  async cambiarEstado(id_usuario: string, habilitada: boolean, id_autor: string) {
    if (id_usuario === id_autor && !habilitada) {
      throw new ConflictException('No puede deshabilitar su propia cuenta');
    }
    await this.db.transaction(async (manager) => {
      // Both accounts are locked, always in the same order: two attendants disabling
      // each other at once would otherwise leave the system without any.
      const cuentas: Array<{ id_usuario: string; estado: boolean; encargado: boolean }> =
        await manager.query(
          `SELECT u.id_usuario, u.estado, EXISTS (
             SELECT 1 FROM usuario_rol ur JOIN rol r USING (id_rol)
             WHERE ur.id_usuario = u.id_usuario AND ur.estado AND r.nombre = 'ADMINISTRADOR') AS encargado
           FROM usuario u WHERE u.id_usuario = ANY($1) ORDER BY u.id_usuario FOR UPDATE OF u`,
          [[id_usuario, id_autor]],
        );
      const autor = cuentas.find((c) => c.id_usuario === id_autor);
      if (!autor?.estado) throw new UnauthorizedException('Sesión no válida');
      const cuenta = cuentas.find((c) => c.id_usuario === id_usuario);
      if (!cuenta?.encargado) throw new NotFoundException('Cuenta de encargado no encontrada');
      if (cuenta.estado === habilitada) return;
      await manager.update(Usuario, { id_usuario }, { estado: habilitada });
      await registrarAccion(
        manager, habilitada ? 'CUENTA_HABILITADA' : 'CUENTA_DESHABILITADA', id_autor, id_usuario);
    });
    return { id_usuario, habilitada };
  }

  /** Latest actions first. There is no route that changes or deletes them. */
  auditoria() {
    return this.db.query(
      `SELECT r.id_registro, r.fecha_hora, r.accion, a.username AS autor, u.username AS cuenta
       FROM registro_cuenta r
       JOIN usuario a ON a.id_usuario = r.id_autor
       JOIN usuario u ON u.id_usuario = r.id_usuario
       ORDER BY r.id_registro DESC LIMIT 100`);
  }
}
