import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { ConfirmarManualDto } from './dto/ocupacion.dto';
import { OcupacionService } from './ocupacion.service';

/** Attendant panel: alerts and manual confirmation of spots. */
@Controller('encargado')
@UseGuards(EncargadoGuard)
export class EncargadoController {
  constructor(private readonly ocupacion: OcupacionService) {}

  @Get('incidencias')
  incidencias() {
    return this.ocupacion.incidenciasPendientes();
  }

  @Post('estancias/:id/ocupacion')
  @HttpCode(200)
  confirmarManual(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmarManualDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.ocupacion.confirmarManual(id, dto.codigo_puesto, encargado);
  }
}
