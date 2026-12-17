import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cercania } from './entities/cercania.entity';
import { Puesto } from './entities/puesto.entity';
import { Zona } from './entities/zona.entity';
import { MapaController } from './mapa.controller';
import { MapaService } from './mapa.service';
import { MapasCliente } from './mapas.cliente';

@Module({
  imports: [TypeOrmModule.forFeature([Zona, Puesto, Cercania])],
  controllers: [MapaController],
  providers: [MapaService, MapasCliente],
  exports: [MapaService],
})
export class MapaModule {}
