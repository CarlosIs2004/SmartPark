import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ConductorGuard, IdEstancia } from '../acceso/conductor.guard';
import { tokenDeCabecera } from '../acceso/token-qr';
import { NovedadDto } from './dto/novedad.dto';
import { ConfirmarOcupacionDto, UbicacionDto } from './dto/ocupacion.dto';
import { ElegirDestinoDto } from './dto/reserva.dto';
import { EntradaService } from './entrada.service';
import { EstanciasService } from './estancias.service';
import { NovedadesService } from './novedades.service';
import { OcupacionService } from './ocupacion.service';
import { ReservasService } from './reservas.service';

/** Driver app. The stay always comes from the QR session, never from the URL. */
@Controller('conductor')
export class ConductorController {
  constructor(
    private readonly entrada: EntradaService,
    private readonly estancias: EstanciasService,
    private readonly reservas: ReservasService,
    private readonly ocupacion: OcupacionService,
    private readonly novedades: NovedadesService,
  ) {}

  @Post('sesion')
  @HttpCode(200)
  abrirSesion(@Headers('authorization') authorization?: string) {
    return this.entrada.abrirSesion(tokenDeCabecera(authorization));
  }

  @Get('estancia')
  @UseGuards(ConductorGuard)
  ver(@IdEstancia() id: string) {
    return this.estancias.ver(id);
  }

  @Post('destino')
  @HttpCode(200)
  @UseGuards(ConductorGuard)
  elegirDestino(@IdEstancia() id: string, @Body() dto: ElegirDestinoDto) {
    return this.reservas.elegirDestino(id, dto.id_zona);
  }

  @Post('ubicacion')
  @HttpCode(200)
  @UseGuards(ConductorGuard)
  ubicar(@IdEstancia() id: string, @Body() dto: UbicacionDto) {
    const { codigo_puesto, ...lectura } = dto;
    return this.ocupacion.registrarUbicacion(id, lectura, codigo_puesto);
  }

  @Post('ocupacion')
  @HttpCode(200)
  @UseGuards(ConductorGuard)
  confirmarOcupacion(
    @IdEstancia() id: string,
    @Body() dto: ConfirmarOcupacionDto,
  ) {
    return this.ocupacion.confirmar(id, dto.codigo_puesto);
  }

  @Get('novedades')
  @UseGuards(ConductorGuard)
  misNovedades(@IdEstancia() id: string) {
    return this.novedades.deEstancia(id);
  }

  @Post('novedades')
  @UseGuards(ConductorGuard)
  reportar(@IdEstancia() id: string, @Body() dto: NovedadDto) {
    return this.novedades.reportar(id, dto);
  }

  @Post('placa-incorrecta')
  @HttpCode(200)
  @UseGuards(ConductorGuard)
  rechazarPlaca(@IdEstancia() id: string) {
    return this.entrada.rechazarPlaca(id);
  }
}
