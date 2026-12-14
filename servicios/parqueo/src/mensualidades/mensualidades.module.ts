import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Mensualidad } from './mensualidad.entity';
import { MensualidadesController } from './mensualidades.controller';
import { MensualidadesService } from './mensualidades.service';

@Module({
  imports: [TypeOrmModule.forFeature([Mensualidad])],
  controllers: [MensualidadesController],
  providers: [MensualidadesService],
  exports: [MensualidadesService],
})
export class MensualidadesModule {}
