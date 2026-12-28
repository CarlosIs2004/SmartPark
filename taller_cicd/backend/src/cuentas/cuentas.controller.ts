import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { UsuarioAutenticado } from '../auth/jwt.strategy';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CuentasService } from './cuentas.service';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { CrearConductorDto, CrearCuentaDto } from './dto/crear-cuenta.dto';

interface Peticion { user: UsuarioAutenticado }

/** Accounts of attendants (RF-24) and monthly drivers (RF-13), for attendants only. */
@Controller('cuentas')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMINISTRADOR')
export class CuentasController {
  constructor(private readonly service: CuentasService) {}

  @Post('encargados')
  crearEncargado(@Body() dto: CrearCuentaDto, @Req() { user }: Peticion) {
    return this.service.crear(dto, 'ADMINISTRADOR', user.id_usuario);
  }

  @Post('conductores')
  crearConductor(@Body() dto: CrearConductorDto, @Req() { user }: Peticion) {
    return this.service.crear(dto, 'LECTOR', user.id_usuario);
  }

  @Patch(':id/estado')
  cambiarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarEstadoDto,
    @Req() { user }: Peticion,
  ) {
    return this.service.cambiarEstado(id, dto.habilitada, user.id_usuario);
  }

  @Get('auditoria')
  auditoria() { return this.service.auditoria(); }
}
