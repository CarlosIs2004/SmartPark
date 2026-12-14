import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { ConfiguracionDto } from './configuracion.dto';
import { ConfiguracionService } from './configuracion.service';

@Controller('configuracion')
@UseGuards(EncargadoGuard)
export class ConfiguracionController {
  constructor(private readonly configuracion: ConfiguracionService) {}

  @Get()
  ver() {
    return this.configuracion.ver();
  }

  @Patch()
  cambiar(
    @Body() dto: ConfiguracionDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.configuracion.cambiar(dto, encargado);
  }
}
