import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UbicacionPuesto } from '../plano/entities/ubicacion-puesto.entity';
import { RutasController } from './rutas.controller';

@Module({
  imports: [TypeOrmModule.forFeature([UbicacionPuesto])],
  controllers: [RutasController],
})
export class RutasModule {}
