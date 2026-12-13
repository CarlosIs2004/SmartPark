import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Puesto } from './entities/puesto.entity';
import { Zona } from './entities/zona.entity';
import { MapaController } from './mapa.controller';
import { MapaService } from './mapa.service';

@Module({
  imports: [TypeOrmModule.forFeature([Zona, Puesto])],
  controllers: [MapaController],
  providers: [MapaService],
})
export class MapaModule {}
