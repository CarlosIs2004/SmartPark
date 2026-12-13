import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistroAuditoria } from '../auditoria/registro-auditoria.entity';
import { MapaModule } from '../mapa/mapa.module';
import { ConductorController } from './conductor.controller';
import { EntradaController } from './entrada.controller';
import { EntradaService } from './entrada.service';
import { Estancia } from './entities/estancia.entity';
import { SesionQr } from './entities/sesion-qr.entity';
import { Vehiculo } from './entities/vehiculo.entity';
import { EstanciasService } from './estancias.service';
import { SimulacionController } from './simulacion.controller';

@Module({
  imports: [
    MapaModule,
    TypeOrmModule.forFeature([Estancia, Vehiculo, SesionQr, RegistroAuditoria]),
  ],
  controllers: [EntradaController, SimulacionController, ConductorController],
  providers: [EstanciasService, EntradaService],
})
export class EstanciasModule {}
