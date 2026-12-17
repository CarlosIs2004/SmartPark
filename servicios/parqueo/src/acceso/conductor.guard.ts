import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Estancia } from '../estancias/entities/estancia.entity';
import { avisoDeCierre } from '../estancias/motivos';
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
    @InjectRepository(Estancia)
    private readonly estancias: Repository<Estancia>,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest();
    const token = tokenDeCabecera(peticion.headers.authorization);
    const sesion =
      token &&
      (await this.sesiones.findOneBy({
        token_hash: resumenToken(token),
      }));
    if (!sesion || sesion.estado === 'EMITIDA') {
      throw new UnauthorizedException('Acceso no válido');
    }
    if (sesion.estado === 'REVOCADA') throw await this.accesoCerrado(sesion);
    peticion.idEstancia = sesion.id_estancia;
    return true;
  }

  /** Tells the driver why the access ended, without any data of the stay. */
  private async accesoCerrado({ id_estancia }: SesionQr) {
    const estancia = await this.estancias.findOneBy({ id_estancia });
    return new UnauthorizedException(
      estancia?.motivo_cierre
        ? avisoDeCierre(estancia.motivo_cierre)
        : 'Acceso no válido',
    );
  }
}

export const IdEstancia = createParamDecorator(
  (_: unknown, contexto: ExecutionContext): string =>
    contexto.switchToHttp().getRequest().idEstancia,
);
