import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegistroAuditoria } from '../auditoria/registro-auditoria.entity';
import { MapaModule } from '../mapa/mapa.module';
import { MensualidadesModule } from '../mensualidades/mensualidades.module';
import { ConductorController } from './conductor.controller';
import { EncargadoController } from './encargado.controller';
import { EntradaController } from './entrada.controller';
import { EntradaService } from './entrada.service';
import { ConfirmacionOcupacion } from './entities/confirmacion-ocupacion.entity';
import { Estancia } from './entities/estancia.entity';
import { Incidencia } from './entities/incidencia.entity';
import { Pago } from './entities/pago.entity';
import { SesionQr } from './entities/sesion-qr.entity';
import { Tarifa } from './entities/tarifa.entity';
import { UbicacionTemporal } from './entities/ubicacion-temporal.entity';
import { Vehiculo } from './entities/vehiculo.entity';
import { EstanciasService } from './estancias.service';
import { NovedadesService } from './novedades.service';
import { OcupacionService } from './ocupacion.service';
import { PagosService } from './pagos.service';
import { ReservasService } from './reservas.service';
import { SalidaService } from './salida.service';
import { SimulacionController } from './simulacion.controller';

@Module({
  imports: [
    MapaModule,
    MensualidadesModule,
    TypeOrmModule.forFeature([
      Estancia,
      Vehiculo,
      SesionQr,
      Tarifa,
      RegistroAuditoria,
      ConfirmacionOcupacion,
      Incidencia,
      UbicacionTemporal,
      Pago,
    ]),
  ],
  controllers: [
    EntradaController,
    SimulacionController,
    ConductorController,
    EncargadoController,
  ],
  providers: [
    EstanciasService,
    EntradaService,
    ReservasService,
    OcupacionService,
    PagosService,
    SalidaService,
    NovedadesService,
  ],
})
export class EstanciasModule {}
