import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Reads from Identidad on behalf of the caller, with the caller's own token. */
export async function consultarIdentidad<T>(
  config: ConfigService,
  ruta: string,
  authorization: string,
): Promise<T> {
  const url = config.get<string>('IDENTIDAD_URL', 'http://127.0.0.1:3000');
  let respuesta: Response;
  try {
    respuesta = await fetch(`${url}${ruta}`, {
      headers: { authorization },
      signal: AbortSignal.timeout(3000),
    });
    if (respuesta.ok) return (await respuesta.json()) as T;
  } catch {
    throw new ServiceUnavailableException('Identidad no disponible');
  }
  if (respuesta.status === 401) {
    throw new UnauthorizedException('Sesión no válida');
  }
  throw new ServiceUnavailableException('Identidad no disponible');
}
