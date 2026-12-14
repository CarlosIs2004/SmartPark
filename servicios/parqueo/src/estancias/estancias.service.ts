import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Puesto } from '../mapa/entities/puesto.entity';
import { Estancia, MotivoCierre } from './entities/estancia.entity';
import { Incidencia } from './entities/incidencia.entity';
import { SesionQr } from './entities/sesion-qr.entity';
import { UbicacionTemporal } from './entities/ubicacion-temporal.entity';

/** Operations on a stay shared by the entrance, the driver and the timers. */
@Injectable()
export class EstanciasService {
  constructor(
    @InjectRepository(Estancia)
    private readonly estancias: Repository<Estancia>,
  ) {}

  /** Locks the stay, so concurrent changes to it run one after another. */
  async bloquear(manager: EntityManager, id: string): Promise<Estancia> {
    const estancia = await manager.findOne(Estancia, {
      where: { id_estancia: id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!estancia) throw new NotFoundException('Estancia no encontrada');
    return estancia;
  }

  /** Spot the stay holds now: none if it was never confirmed or it is closed. */
  puestoRetenido(estancia: Estancia): string | null {
    if (estancia.ocupacion === 'NO_CONFIRMADA' || estancia.estado === 'CERRADA')
      return null;
    return estancia.id_puesto_ocupado ?? estancia.id_puesto_asignado;
  }

  /** Cancels the stay, frees its spot and revokes the driver's access. */
  async cancelar(
    manager: EntityManager,
    estancia: Estancia,
    motivo: MotivoCierre,
  ): Promise<void> {
    await manager.update(Estancia, estancia.id_estancia, {
      estado: 'CANCELADA',
      motivo_cierre: motivo,
    });
    if (estancia.id_puesto_asignado) {
      await manager.update(Puesto, estancia.id_puesto_asignado, {
        estado: 'DISPONIBLE',
      });
    }
    await this.revocarAcceso(manager, estancia.id_estancia);
  }

  /** RF-12: ends the stay, frees the spot it holds and revokes the QR. */
  async cerrar(manager: EntityManager, estancia: Estancia): Promise<void> {
    const { id_estancia } = estancia;
    const ahora = new Date();
    await manager.update(Estancia, id_estancia, {
      estado: 'CERRADA',
      motivo_cierre: 'SALIDA_REGISTRADA',
      fecha_hora_salida: ahora,
    });
    const id_puesto = this.puestoRetenido(estancia);
    if (id_puesto) {
      await manager.update(Puesto, id_puesto, { estado: 'DISPONIBLE' });
    }
    await manager.delete(UbicacionTemporal, id_estancia);
    // Nothing is left to check at the spot once the vehicle is gone.
    await manager.update(
      Incidencia,
      { id_estancia, estado: 'PENDIENTE' },
      { estado: 'RESUELTA', fecha_resolucion: ahora },
    );
    await this.revocarAcceso(manager, id_estancia);
  }

  private async revocarAcceso(manager: EntityManager, id_estancia: string) {
    await manager.update(
      SesionQr,
      { id_estancia },
      { estado: 'REVOCADA', fecha_revocacion: new Date() },
    );
  }

  async ver(id: string) {
    const estancia = await this.estancias.findOne({
      where: { id_estancia: id },
      relations: {
        vehiculo: true,
        destino: true,
        puesto_asignado: true,
        puesto_ocupado: true,
      },
    });
    if (!estancia) throw new NotFoundException('Estancia no encontrada');
    const puesto = this.puestoRetenido(estancia)
      ? (estancia.puesto_ocupado ?? estancia.puesto_asignado)
      : null;
    return {
      id_estancia: estancia.id_estancia,
      codigo: estancia.codigo,
      estado: estancia.estado,
      ocupacion: estancia.ocupacion,
      es_mensual: estancia.es_mensual,
      motivo_cierre: estancia.motivo_cierre,
      placa: estancia.vehiculo?.placa ?? null,
      placa_leida: estancia.placa_leida,
      destino: estancia.destino?.nombre ?? null,
      puesto: puesto && {
        codigo: puesto.codigo,
        coord_x: puesto.coord_x,
        coord_y: puesto.coord_y,
        estado: puesto.estado,
      },
      fecha_hora_solicitud: estancia.fecha_hora_solicitud,
      fecha_limite_confirmacion: estancia.fecha_limite_confirmacion,
      fecha_hora_ingreso: estancia.fecha_hora_ingreso,
      fecha_limite_salida: estancia.fecha_limite_salida,
      fecha_hora_salida: estancia.fecha_hora_salida,
    };
  }
}
