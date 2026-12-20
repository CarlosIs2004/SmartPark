import { Controller, Get } from '@nestjs/common';
import { MapaService } from './mapa.service';

@Controller('mapa')
export class MapaController {
  constructor(private readonly mapa: MapaService) {}

  @Get()
  obtener() {
    return this.mapa.obtener();
  }
}
