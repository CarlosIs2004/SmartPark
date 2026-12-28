import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { DataSource, EntityManager, MoreThan, Repository } from 'typeorm';
import { Persona } from '../persona/entities/persona.entity';
import { Usuario } from './entities/usuario.entity';
import { VerificacionUsuario } from './entities/verificacion-usuario.entity';
import { VerificarDto } from './dto/verificar.dto';
import { registrarAccion } from '../cuentas/registro-cuenta';
import { LoginDto } from './dto/login.dto';
import { CodigoService } from './codigo.service';
import { MailService } from './mail.service';

// Access token lifetime: sign option and login response share this value.
export const JWT_EXPIRES_IN = '30m';

// Codes an account can receive in an hour. Each one allows 5 attempts, so without
// this limit asking for new codes would allow guessing one.
const CODIGOS_POR_HORA = 5;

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

  /** Stores a new code, valid for 10 minutes, and returns it to be sent by e-mail. */
  async nuevoCodigo(manager: EntityManager, id_usuario: string): Promise<string> {
    const codigo = this.codigo.generar();
    await manager.save(VerificacionUsuario, manager.create(VerificacionUsuario, {
      id_usuario, codigo_hash: this.codigo.resumen(codigo),
      vence_en: new Date(Date.now() + 10 * 60 * 1000), intentos: 0, usado: false,
    }));
    return codigo;
  }

  async enviarCodigo(destino: string, username: string, codigo: string): Promise<boolean> {
    try {
      await this.mail.enviarCodigo(destino, username, codigo);
      return true;
    } catch (error) {
      this.logger.warn(`Correo no entregado; usar /auth/reenviar. Motivo: ${String(error)}`);
      return false;
    }
  }

  async reenviar(username: string) {
    const usuario = await this.usuarios.findOneBy({ username });
    // Evita revelar si existe o está verificado. La limitación de reenvíos se hace en el controlador.
    if (!usuario || !usuario.estado || usuario.correo_verificado) {
      return { mensaje: 'Si la cuenta está pendiente, se procesará el reenvío.' };
    }
    const datos = await this.db.transaction(async (manager) => {
      // One request at a time per account: the count below has to be exact.
      await manager.query('SELECT 1 FROM usuario WHERE id_usuario = $1 FOR UPDATE', [usuario.id_usuario]);
      const recientes = await manager.countBy(VerificacionUsuario, {
        id_usuario: usuario.id_usuario,
        fecha_creacion: MoreThan(new Date(Date.now() - 60 * 60 * 1000)),
      });
      if (recientes >= CODIGOS_POR_HORA) return null;
      await manager.update(VerificacionUsuario,
        { id_usuario: usuario.id_usuario, usado: false }, { usado: true });
      const codigo = await this.nuevoCodigo(manager, usuario.id_usuario);
      const persona = await manager.findOne(Persona, { where: { id_persona: usuario.id_persona } });
      return persona && { correo: persona.correo, codigo };
    });
    if (datos) await this.enviarCodigo(datos.correo, username, datos.codigo);
    return { mensaje: 'Si la cuenta está pendiente, se procesará el reenvío.' };
  }

  /** Activates the account: the code proves the holder, who defines the password (RF-19, RF-24). */
  async verificar(dto: VerificarDto) {
    const resultado = await this.db.transaction(async (manager) => {
      // The account first and its code after, the same order as reenviar. The lock also
      // keeps an attendant from disabling the account in the meantime.
      const usuario = await manager.findOne(Usuario, {
        where: { username: dto.username }, lock: { mode: 'pessimistic_write' },
      });
      if (!usuario || !usuario.estado || usuario.correo_verificado) return false;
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
      await manager.save(verificacion);
      await manager.update(Usuario, { id_usuario: usuario.id_usuario },
        { correo_verificado: true, password_hash: await hash(dto.password, 12) });
      await registrarAccion(manager, 'CUENTA_ACTIVADA', usuario.id_usuario, usuario.id_usuario);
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
      p.nombres, p.apellidos, p.identificacion, p.correo, p.telefono,
      CASE WHEN NOT u.estado THEN 'DESHABILITADA'
           WHEN NOT u.correo_verificado THEN 'PENDIENTE'
           ELSE 'HABILITADA' END AS estado,
      ARRAY(SELECT r.nombre FROM usuario_rol ur JOIN rol r USING (id_rol)
            WHERE ur.id_usuario = u.id_usuario AND ur.estado AND r.estado ORDER BY r.nombre) AS roles
      FROM usuario u JOIN persona p ON p.id_persona = u.id_persona
      ORDER BY u.fecha_creacion DESC`);
  }
}
