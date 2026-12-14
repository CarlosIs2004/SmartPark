import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EncargadoActual, EncargadoGuard } from '../acceso/encargado.guard';
import type { Encargado } from '../acceso/encargado.guard';
import { CorregirPlacaDto, PlacaProvisionalDto } from './dto/entrada.dto';
import { ElegirDestinoDto } from './dto/reserva.dto';
import { EntradaService } from './entrada.service';
import { ReservasService } from './reservas.service';

/** Entrance screen (P-12) and plate correction (P-04), run by the attendant. */
@Controller('entrada')
@UseGuards(EncargadoGuard)
export class EntradaController {
  constructor(
    private readonly entrada: EntradaService,
    private readonly reservas: ReservasService,
  ) {}

  @Get('actual')
  actual() {
    return this.entrada.actual();
  }

  @Get('en-espera')
  enEspera() {
    return this.entrada.enEspera();
  }

  @Post(':id/qr')
  emitirQr(@Param('id', ParseUUIDPipe) id: string) {
    return this.entrada.emitirQr(id);
  }

  @Post(':id/destino')
  @HttpCode(200)
  asignarPuesto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ElegirDestinoDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.reservas.elegirDestino(id, dto.id_zona, encargado);
  }

  @Post(':id/placa-incorrecta')
  @HttpCode(200)
  rechazarPlaca(
    @Param('id', ParseUUIDPipe) id: string,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.rechazarPlaca(id, encargado);
  }

  @Patch(':id/placa')
  corregirPlaca(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorregirPlacaDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.corregirPlaca(id, dto.placa, encargado);
  }

  @Patch(':id/provisional')
  asignarProvisional(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PlacaProvisionalDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.asignarProvisional(id, dto.descripcion, encargado);
  }
}
