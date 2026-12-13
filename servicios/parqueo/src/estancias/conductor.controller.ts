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
import { ElegirDestinoDto } from './dto/reserva.dto';
import { EntradaService } from './entrada.service';
import { EstanciasService } from './estancias.service';
import { ReservasService } from './reservas.service';

/** Driver app. The stay always comes from the QR session, never from the URL. */
@Controller('conductor')
export class ConductorController {
  constructor(
    private readonly entrada: EntradaService,
    private readonly estancias: EstanciasService,
    private readonly reservas: ReservasService,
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

  @Post('placa-incorrecta')
  @HttpCode(200)
  @UseGuards(ConductorGuard)
  rechazarPlaca(@IdEstancia() id: string) {
    return this.entrada.rechazarPlaca(id);
  }
}
