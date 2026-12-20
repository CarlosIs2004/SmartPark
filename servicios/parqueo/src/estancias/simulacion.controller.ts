import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { LecturaPlacaDto } from './dto/entrada.dto';
import { TalanqueraDto } from './dto/reserva.dto';
import { EntradaService } from './entrada.service';
import { ReservasService } from './reservas.service';
import { SalidaService } from './salida.service';

/** RF-20: events that a real camera or gate would send. */
@Controller('simulacion')
@UseGuards(EncargadoGuard)
export class SimulacionController {
  constructor(
    private readonly entrada: EntradaService,
    private readonly reservas: ReservasService,
    private readonly salida: SalidaService,
  ) {}

  @Post('lectura-entrada')
  leerPlaca(
    @Body() dto: LecturaPlacaDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.registrarLectura(dto.placa, encargado);
  }

  @Post('talanquera-entrada')
  @HttpCode(200)
  levantarTalanquera(
    @Body() dto: TalanqueraDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.reservas.registrarIngreso(dto.id_estancia, encargado);
  }

  @Post('lectura-salida')
  @HttpCode(200)
  leerPlacaSalida(
    @Body() dto: LecturaPlacaDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.salida.registrarLectura(dto.placa, encargado);
  }
}
