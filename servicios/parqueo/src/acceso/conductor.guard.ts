import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SesionQr } from '../estancias/entities/sesion-qr.entity';
import { resumenToken, tokenDeCabecera } from './token-qr';

/**
 * Binds the request to the stay of its QR session (RNF-04). Routes never take a
 * stay id from the driver, so one token cannot reach another vehicle's data.
 */
@Injectable()
export class ConductorGuard implements CanActivate {
  constructor(
    @InjectRepository(SesionQr) private readonly sesiones: Repository<SesionQr>,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest();
    const token = tokenDeCabecera(peticion.headers.authorization);
    const sesion =
      token &&
      (await this.sesiones.findOneBy({
        token_hash: resumenToken(token),
        estado: 'ABIERTA',
      }));
    if (!sesion) throw new UnauthorizedException('Acceso no válido');
    peticion.idEstancia = sesion.id_estancia;
    return true;
  }
}

export const IdEstancia = createParamDecorator(
  (_: unknown, contexto: ExecutionContext): string =>
    contexto.switchToHttp().getRequest().idEstancia,
);
