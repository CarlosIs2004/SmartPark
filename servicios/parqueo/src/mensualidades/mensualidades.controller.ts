import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { MensualidadDto } from './mensualidad.dto';
import { MensualidadesService } from './mensualidades.service';

@Controller('mensualidades')
@UseGuards(EncargadoGuard)
export class MensualidadesController {
  constructor(private readonly mensualidades: MensualidadesService) {}

  @Get()
  listar() {
    return this.mensualidades.listar();
  }

  @Post()
  registrar(
    @Body() dto: MensualidadDto,
    @EncargadoActual() encargado: Encargado,
    @Headers('authorization') authorization: string,
  ) {
    return this.mensualidades.registrar(dto, encargado, authorization);
  }
}
