import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UbicacionPuesto } from '../plano/entities/ubicacion-puesto.entity';
import { ENTRADA, largo, rutaHasta } from './geometria';
import { OrigenDto } from './origen.dto';

const redondear = (valor: number) => Math.round(valor * 100) / 100;

@Controller('rutas')
export class RutasController {
  constructor(
    @InjectRepository(UbicacionPuesto)
    private readonly ubicaciones: Repository<UbicacionPuesto>,
  ) {}

  @Get(':codigo')
  async obtener(@Param('codigo') codigo: string, @Query() origen: OrigenDto) {
    if ((origen.x === undefined) !== (origen.y === undefined)) {
      throw new BadRequestException('Envíe x e y juntos');
    }
    const puesto = await this.ubicaciones.findOneBy({ codigo });
    const puntos =
      puesto &&
      rutaHasta(
        origen.x === undefined ? ENTRADA : { x: origen.x, y: origen.y! },
        puesto,
      );
    if (!puntos) throw new NotFoundException('Puesto no encontrado');

    return {
      codigo,
      puntos: puntos.map(({ x, y }) => ({ x: redondear(x), y: redondear(y) })),
      largo_m: redondear(largo(puntos)),
    };
  }
}
