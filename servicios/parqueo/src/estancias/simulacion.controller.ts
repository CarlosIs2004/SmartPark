import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { LecturaPlacaDto } from './dto/entrada.dto';
import { EntradaService } from './entrada.service';

/** RF-20: events that a real camera or gate would send. */
@Controller('simulacion')
@UseGuards(EncargadoGuard)
export class SimulacionController {
  constructor(private readonly entrada: EntradaService) {}

  @Post('lectura-entrada')
  leerPlaca(
    @Body() dto: LecturaPlacaDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.registrarLectura(dto.placa, encargado);
  }
}
