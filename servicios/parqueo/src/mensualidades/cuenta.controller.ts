import {
  Controller,
  Get,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { consultarIdentidad } from '../acceso/identidad';
import { MensualidadesService } from './mensualidades.service';

/** Monthly driver. The account always comes from the token, never from the URL. */
@Controller('cuenta')
export class CuentaController {
  constructor(
    private readonly config: ConfigService,
    private readonly mensualidades: MensualidadesService,
  ) {}

  @Get('mensualidades')
  async propias(@Headers('authorization') authorization?: string) {
    if (!authorization) throw new UnauthorizedException('Sesión no válida');
    const { id_usuario } = await consultarIdentidad<{ id_usuario: string }>(
      this.config,
      '/auth/perfil',
      authorization,
    );
    return this.mensualidades.deUsuario(id_usuario);
  }
}
