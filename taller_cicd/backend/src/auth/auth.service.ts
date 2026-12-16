import { BadRequestException, ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { Persona } from '../persona/entities/persona.entity';
import { Usuario } from './entities/usuario.entity';
import { UsuarioRol } from '../rol/entities/usuario-rol.entity';
import { VerificacionUsuario } from './entities/verificacion-usuario.entity';
import { RegistroDto } from './dto/registro.dto';
import { VerificarDto } from './dto/verificar.dto';
import { LoginDto } from './dto/login.dto';
import { CodigoService } from './codigo.service';
import { MailService } from './mail.service';

// Access token lifetime: sign option and login response share this value.
export const JWT_EXPIRES_IN = '30m';

// Hash of a random value nobody knows; only used to equalize login timing.
const HASH_FICTICIO = '$2b$12$3S1hET6Qe39V86hBDnqi6OGXZVDxdGysuahdj4E6A0O0BMW8PJn5q';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    private readonly jwt: JwtService,
    private readonly codigo: CodigoService,
    private readonly mail: MailService,
  ) {}

  private nuevaVerificacion(id_usuario: string, codigo: string): Partial<VerificacionUsuario> {
    return {
      id_usuario, codigo_hash: this.codigo.resumen(codigo),
      vence_en: new Date(Date.now() + 10 * 60 * 1000), intentos: 0, usado: false,
    };
  }

  private async enviar(destino: string, codigo: string): Promise<boolean> {
    try {
      await this.mail.enviarCodigo(destino, codigo);
      return true;
    } catch (error) {
      this.logger.warn(`Correo no entregado; usar /auth/reenviar. Motivo: ${String(error)}`);
      return false;
    }
  }

  async registrar(dto: RegistroDto) {
    const codigo = this.codigo.generar();
    let id_usuario: string;
    try {
      id_usuario = await this.db.transaction(async (manager) => {
        if (await manager.findOne(Persona, { where: { identificacion: dto.identificacion } })) {
          throw new ConflictException('Identificación ya registrada');
        }
        if (await manager.findOne(Usuario, { where: { username: dto.username } })) {
          throw new ConflictException('Nombre de usuario no disponible');
        }
        const roles: Array<{ id_rol: string }> = await manager.query(
          'SELECT id_rol FROM rol WHERE nombre = $1 AND estado = TRUE', ['LECTOR'],
        );
        if (!roles.length) throw new BadRequestException('Falta el rol LECTOR: ejecutar 03_auth.sql');
        const persona = await manager.save(Persona, manager.create(Persona, {
          nombres: dto.nombres, apellidos: dto.apellidos,
          identificacion: dto.identificacion, correo: dto.correo,
          telefono: dto.telefono ?? null, estado: true,
        }));
        const usuario = await manager.save(Usuario, manager.create(Usuario, {
          id_persona: persona.id_persona,
          username: dto.username,
          password_hash: await hash(dto.password, 12),
          estado: true, correo_verificado: false,
        }));
        await manager.save(UsuarioRol, manager.create(UsuarioRol, {
          id_usuario: usuario.id_usuario, id_rol: roles[0].id_rol, estado: true,
        }));
        await manager.save(VerificacionUsuario,
          manager.create(VerificacionUsuario, this.nuevaVerificacion(usuario.id_usuario, codigo)));
        return usuario.id_usuario;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw new ConflictException('Identificación o usuario ya registrado');
      }
      throw error;
    }
    const enviado = await this.enviar(dto.correo, codigo);
    return { id_usuario, verificado: false, correo_enviado: enviado,
      mensaje: enviado ? 'Cuenta creada. Revisar Mailpit para obtener el código.' :
        'Cuenta creada, pero falló el correo. Utilizar /auth/reenviar.' };
  }

  async reenviar(username: string) {
    const usuario = await this.usuarios.findOneBy({ username });
    // Evita revelar si existe o está verificado. La limitación de reenvíos se hace en el controlador.
    if (!usuario || usuario.correo_verificado) {
      return { mensaje: 'Si la cuenta está pendiente, se procesará el reenvío.' };
    }
    const codigo = this.codigo.generar();
    const datos = await this.db.transaction(async (manager) => {
      await manager.update(VerificacionUsuario,
        { id_usuario: usuario.id_usuario, usado: false }, { usado: true });
      await manager.save(VerificacionUsuario,
        manager.create(VerificacionUsuario, this.nuevaVerificacion(usuario.id_usuario, codigo)));
      const persona = await manager.findOne(Persona, { where: { id_persona: usuario.id_persona } });
      return persona?.correo;
    });
    if (datos) await this.enviar(datos, codigo);
    return { mensaje: 'Si la cuenta está pendiente, se procesará el reenvío.' };
  }

  async verificar(dto: VerificarDto) {
    const resultado = await this.db.transaction(async (manager) => {
      const usuario = await manager.findOne(Usuario, { where: { username: dto.username } });
      if (!usuario || usuario.correo_verificado) return false;
      const verificacion = await manager.getRepository(VerificacionUsuario)
        .createQueryBuilder('v')
        .where('v.id_usuario = :id AND v.usado = false', { id: usuario.id_usuario })
        .orderBy('v.fecha_creacion', 'DESC')
        .setLock('pessimistic_write')
        .getOne();
      if (!verificacion) return false;
      if (verificacion.intentos >= 5 || verificacion.vence_en.getTime() < Date.now()) return false;
      if (!this.codigo.coincide(dto.codigo, verificacion.codigo_hash)) {
        // No lanzar dentro de la transacción: eso desharía el incremento de intentos.
        verificacion.intentos += 1;
        await manager.save(verificacion);
        return false;
      }
      verificacion.usado = true;
      usuario.correo_verificado = true;
      await manager.save(verificacion);
      await manager.save(usuario);
      return true;
    });
    if (!resultado) throw new BadRequestException('Código inválido, usado o caducado');
    return { mensaje: 'Correo verificado; ya puede iniciar sesión' };
  }

  async login(dto: LoginDto) {
    const usuario = await this.usuarios.findOneBy({ username: dto.username });
    // Always run bcrypt (against a dummy cost-12 hash when the user is unknown) and
    // use one message, so neither timing nor text reveals which usernames exist.
    const valida = await compare(dto.password, usuario?.password_hash ?? HASH_FICTICIO);
    if (!usuario || !usuario.estado || !valida) {
      throw new UnauthorizedException('Credenciales inválidas');
    }
    if (!usuario.correo_verificado) {
      throw new UnauthorizedException('Correo no verificado');
    }
    const access_token = await this.jwt.signAsync({
      sub: usuario.id_usuario, username: usuario.username,
    });
    return { access_token, token_type: 'Bearer', expires_in: JWT_EXPIRES_IN };
  }

  async listarUsuarios() {
    // No devolver nunca password_hash ni códigos de verificación.
    return this.db.query(`SELECT u.id_usuario, u.username, u.correo_verificado,
      p.nombres, p.apellidos
      FROM usuario u JOIN persona p ON p.id_persona = u.id_persona
      ORDER BY u.fecha_creacion DESC`);
  }
}
