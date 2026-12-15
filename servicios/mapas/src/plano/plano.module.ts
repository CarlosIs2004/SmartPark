import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cercania } from './entities/cercania.entity';
import { UbicacionPuesto } from './entities/ubicacion-puesto.entity';
import { Zona } from './entities/zona.entity';
import { PlanoController } from './plano.controller';
import { PlanoService } from './plano.service';

@Module({
  imports: [TypeOrmModule.forFeature([Zona, UbicacionPuesto, Cercania])],
  controllers: [PlanoController],
  providers: [PlanoService],
  exports: [PlanoService],
})
export class PlanoModule {}
