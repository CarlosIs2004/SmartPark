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
import { ContingenciaDto } from './dto/contingencia.dto';
import { ResolucionDto } from './dto/novedad.dto';
import { ConfirmarManualDto } from './dto/ocupacion.dto';
import { EstanciasService } from './estancias.service';
import { NovedadesService } from './novedades.service';
import { EntradaService } from './entrada.service';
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
    private readonly novedades: NovedadesService,
    private readonly entrada: EntradaService,
    private readonly estancias: EstanciasService,
  ) {}

  @Get('auditoria')
  auditoria() {
    return this.estancias.ultimasAcciones();
  }

  @Get('estancias')
  estanciasDentro() {
    return this.pagos.estanciasDentro();
  }

  @Post('contingencia')
  cargarContingencia(
    @Body() dto: ContingenciaDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.entrada.cargarContingencia(dto, encargado);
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
    return this.novedades.abiertas();
  }

  @Post('incidencias/:id/revision')
  @HttpCode(200)
  revisar(
    @Param('id', ParseUUIDPipe) id: string,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.novedades.revisar(id, encargado);
  }

  @Post('incidencias/:id/resolucion')
  @HttpCode(200)
  resolver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolucionDto,
    @EncargadoActual() encargado: Encargado,
  ) {
    return this.novedades.resolver(id, dto.solucion, encargado);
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
