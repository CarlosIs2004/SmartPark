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
import { PagoDto, SalidaManualDto } from './dto/salida.dto';
import { ConfirmarManualDto } from './dto/ocupacion.dto';
import { OcupacionService } from './ocupacion.service';
import { PagosService } from './pagos.service';
import { SalidaService } from './salida.service';

/** Attendant panel: alerts, manual confirmation of spots, payment and exit. */
@Controller('encargado')
@UseGuards(EncargadoGuard)
export class EncargadoController {
  constructor(
    private readonly ocupacion: OcupacionService,
    private readonly pagos: PagosService,
    private readonly salida: SalidaService,
  ) {}

  @Get('estancias')
  estancias() {
    return this.pagos.estanciasDentro();
  }

  @Post('estancias/:id/liquidacion')
  @HttpCode(200)
  liquidar(@Param('id', ParseUUIDPipe) id: string) {
    return this.pagos.liquidar(id);
  }

  @Post('estancias/:id/pagos')
  @HttpCode(200)
  pagar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PagoDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.pagos.confirmar(id, dto, encargado);
  }

  @Post('estancias/:id/salida')
  @HttpCode(200)
  autorizarSalida(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SalidaManualDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.salida.autorizarManual(id, dto, encargado);
  }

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
