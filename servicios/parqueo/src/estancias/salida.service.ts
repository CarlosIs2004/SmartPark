import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, Not } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditarEstancia } from '../auditoria/auditar';
import { MensualidadesService } from '../mensualidades/mensualidades.service';
import { SalidaManualDto } from './dto/salida.dto';
import { Estancia } from './entities/estancia.entity';
import { EstadoIncidencia, Incidencia } from './entities/incidencia.entity';
import { Vehiculo } from './entities/vehiculo.entity';
import { EstanciasService } from './estancias.service';
import { normalizarPlaca } from './placa';

const MENSAJES = {
  PLACA_NO_IDENTIFICADA: 'La placa no corresponde a un vehículo dentro',
  PAGO_PENDIENTE: 'El pago no está confirmado',
  GRACIA_VENCIDA: 'Venció el tiempo para salir; hay que recalcular el cobro',
  INCIDENCIA_PENDIENTE: 'Hay una incidencia por revisar',
  COMPROBACIONES_INCOMPLETAS: 'Faltan comprobaciones del vehículo sin placa',
};
type Rechazo = keyof typeof MENSAJES;

@Injectable()
export class SalidaService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
    private readonly mensualidades: MensualidadesService,
  ) {}

  /** RF-11: the exit camera read a plate; the gate opens only if all is right. */
  async registrarLectura(lectura: string, encargado: Encargado) {
    const placa = normalizarPlaca(lectura);
    const dentro =
      placa &&
      (await this.db.getRepository(Estancia).findOneBy({
        vehiculo: { placa },
        estado: In(['ACTIVA', 'PAGADA']),
      }));
    if (!dentro) throw rechazar('PLACA_NO_IDENTIFICADA');

    return this.autorizar(dentro.id_estancia, async (manager, estancia) => {
      const rechazo =
        (await this.faltaPago(manager, estancia)) ??
        ((await manager.existsBy(Incidencia, {
          id_estancia: estancia.id_estancia,
          estado: Not<EstadoIncidencia>('RESUELTA'),
        }))
          ? 'INCIDENCIA_PENDIENTE'
          : null);
      await auditarEstancia(manager, {
        accion: rechazo ? 'SALIDA_RECHAZADA' : 'SALIDA_AUTORIZADA',
        id_estancia: estancia.id_estancia,
        origen: 'SIMULADO',
        id_usuario: encargado.id_usuario,
        detalle: rechazo ?? `Lectura: ${lectura}`,
      });
      return rechazo;
    });
  }

  /** Vehicles the camera cannot identify, or with an incident (RF-11). */
  autorizarManual(id: string, dto: SalidaManualDto, encargado: Encargado) {
    return this.autorizar(id, async (manager, estancia) => {
      const vehiculo = await manager.findOneByOrFail(Vehiculo, {
        id_vehiculo: estancia.id_vehiculo!,
      });
      const comprobado =
        dto.qr_verificado &&
        dto.imagen_verificada &&
        dto.descripcion_verificada;
      const rechazo =
        (await this.faltaPago(manager, estancia)) ??
        (vehiculo.es_provisional && !comprobado
          ? 'COMPROBACIONES_INCOMPLETAS'
          : null);
      await auditarEstancia(manager, {
        accion: rechazo ? 'SALIDA_RECHAZADA' : 'SALIDA_MANUAL',
        id_estancia: id,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: rechazo ?? `${vehiculo.placa}: ${dto.motivo}`,
      });
      return rechazo;
    });
  }

  private async autorizar(
    id: string,
    revisar: (
      manager: EntityManager,
      estancia: Estancia,
    ) => Promise<Rechazo | null>,
  ) {
    const rechazo = await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (!['ACTIVA', 'PAGADA'].includes(estancia.estado)) {
        throw new ConflictException('El vehículo no está en el parqueadero');
      }
      const motivo = await revisar(manager, estancia);
      if (!motivo) await this.estancias.cerrar(manager, estancia);
      return motivo;
    });
    // Thrown after the commit: the rejected attempt stays in the audit trail.
    if (rechazo) throw rechazar(rechazo);
    return this.estancias.ver(id);
  }

  /**
   * RN-07 and RN-08: nobody leaves without a confirmed payment still in time,
   * except under a monthly pass in force (RF-22).
   */
  private async faltaPago(
    manager: EntityManager,
    estancia: Estancia,
  ): Promise<Rechazo | null> {
    const ahora = new Date();
    const fin = await this.mensualidades.finCobertura(manager, estancia);
    if (fin && fin > ahora) return null;
    if (estancia.estado !== 'PAGADA') return 'PAGO_PENDIENTE';
    return ahora > estancia.fecha_limite_salida! ? 'GRACIA_VENCIDA' : null;
  }
}

const rechazar = (codigo: Rechazo) =>
  new ConflictException({ codigo, message: MENSAJES[codigo] });
