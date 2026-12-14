import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { consultarIdentidad } from './identidad';

export interface Encargado {
  id_usuario: string;
  username: string;
  roles: string[];
}

/**
 * Asks Identidad who the caller is on every request, so revoking an account or a
 * role takes effect at once and this service never needs the JWT secret.
 */
@Injectable()
export class EncargadoGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest();
    const authorization: string | undefined = peticion.headers.authorization;
    if (!authorization) throw new UnauthorizedException('Sesión no válida');

    const perfil = await consultarIdentidad<Encargado>(
      this.config,
      '/auth/perfil',
      authorization,
    );
    // Identidad still names this role ADMINISTRADOR; see .env.example.
    const rol = this.config.get<string>('ROL_ENCARGADO', 'ENCARGADO');
    if (!perfil.roles?.includes(rol)) {
      throw new ForbiddenException('Permiso insuficiente');
    }
    peticion.encargado = perfil;
    return true;
  }
}

export const EncargadoActual = createParamDecorator(
  (_: unknown, contexto: ExecutionContext): Encargado =>
    contexto.switchToHttp().getRequest().encargado,
);
