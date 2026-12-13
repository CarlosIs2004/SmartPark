import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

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

    const perfil = await this.consultarPerfil(authorization);
    // Identidad still names this role ADMINISTRADOR; see .env.example.
    const rol = this.config.get<string>('ROL_ENCARGADO', 'ENCARGADO');
    if (!perfil.roles?.includes(rol)) {
      throw new ForbiddenException('Permiso insuficiente');
    }
    peticion.encargado = perfil;
    return true;
  }

  private async consultarPerfil(authorization: string): Promise<Encargado> {
    const url = this.config.get<string>(
      'IDENTIDAD_URL',
      'http://127.0.0.1:3000',
    );
    let respuesta: Response;
    try {
      respuesta = await fetch(`${url}/auth/perfil`, {
        headers: { authorization },
        signal: AbortSignal.timeout(3000),
      });
      if (respuesta.ok) return (await respuesta.json()) as Encargado;
    } catch {
      throw new ServiceUnavailableException('Identidad no disponible');
    }
    if (respuesta.status === 401) {
      throw new UnauthorizedException('Sesión no válida');
    }
    throw new ServiceUnavailableException('Identidad no disponible');
  }
}

export const EncargadoActual = createParamDecorator(
  (_: unknown, contexto: ExecutionContext): Encargado =>
    contexto.switchToHttp().getRequest().encargado,
);
