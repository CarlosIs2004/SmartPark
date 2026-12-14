import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Mensualidad } from './mensualidad.entity';
import { CuentaController } from './cuenta.controller';
import { MensualidadesController } from './mensualidades.controller';
import { MensualidadesService } from './mensualidades.service';

@Module({
  imports: [TypeOrmModule.forFeature([Mensualidad])],
  controllers: [MensualidadesController, CuentaController],
  providers: [MensualidadesService],
  exports: [MensualidadesService],
})
export class MensualidadesModule {}
