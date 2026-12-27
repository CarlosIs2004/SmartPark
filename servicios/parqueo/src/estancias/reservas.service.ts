import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { DataSource, EntityManager, IsNull, LessThan } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditarEstancia } from '../auditoria/auditar';
import { Puesto } from '../mapa/entities/puesto.entity';
import { MapaService } from '../mapa/mapa.service';
import { MensualidadesService } from '../mensualidades/mensualidades.service';
import { bloquearAsignaciones } from './candado-asignacion';
import { Estancia } from './entities/estancia.entity';
import { Tarifa } from './entities/tarifa.entity';
import { EstanciasService } from './estancias.service';
import { avisoDeCierre } from './motivos';

@Injectable()
export class ReservasService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
    private readonly mapa: MapaService,
    private readonly mensualidades: MensualidadesService,
  ) {}

  /** RF-05: reserves the nearest free spot to the chosen block. */
  async elegirDestino(id: string, id_zona: string, encargado?: Encargado) {
    const cercanos = await this.mapa.puestosPorCercania(id_zona);
    if (!cercanos.length) throw new BadRequestException('Destino no válido');

    const asignado = await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (estancia.estado !== 'SOLICITADA' || estancia.id_puesto_asignado) {
        throw new ConflictException('La solicitud ya no admite elegir destino');
      }
      const id_puesto = await this.reservarPrimeroLibre(manager, cercanos);
      if (!id_puesto) {
        await this.estancias.cancelar(manager, estancia, 'PARQUEADERO_LLENO');
        return false;
      }
      await manager.update(Estancia, id, {
        id_zona_destino: id_zona,
        id_puesto_asignado: id_puesto,
        fecha_limite_confirmacion: await this.limiteReserva(manager),
      });
      if (encargado) {
        // RN-09: the driver has no phone or connection.
        await auditarEstancia(manager, {
          accion: 'ASIGNACION_DESDE_PANEL',
          id_estancia: id,
          origen: 'ENCARGADO',
          id_usuario: encargado.id_usuario,
        });
      }
      return true;
    });
    // Thrown after the commit: the closed request has to stay closed (RF-06).
    if (!asignado) {
      throw new ConflictException(avisoDeCierre('PARQUEADERO_LLENO'));
    }
    return this.estancias.ver(id);
  }

  /** RF-08: the gate went up, so the vehicle is inside. */
  async registrarIngreso(id: string, encargado: Encargado) {
    const ingreso = await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      const limite = estancia.fecha_limite_confirmacion;
      if (estancia.estado !== 'SOLICITADA' || !limite) {
        throw new ConflictException(
          'La estancia no tiene un ingreso pendiente',
        );
      }
      if (limite <= new Date()) {
        await this.estancias.cancelar(manager, estancia, 'RESERVA_CANCELADA');
        return false;
      }
      const ahora = new Date();
      await manager.update(Estancia, id, {
        estado: 'ACTIVA',
        fecha_hora_ingreso: ahora,
        es_mensual: await this.mensualidades.cubre(
          manager,
          estancia.id_vehiculo!,
          ahora,
        ),
      });
      await auditarEstancia(manager, {
        accion: 'INGRESO_TALANQUERA',
        id_estancia: id,
        origen: 'SIMULADO',
        id_usuario: encargado.id_usuario,
      });
      return true;
    });
    if (!ingreso) {
      throw new ConflictException(avisoDeCierre('RESERVA_CANCELADA'));
    }
    return this.estancias.ver(id);
  }

  /** RN-05: cancels reservations whose vehicle never came in. */
  @Interval(Number(process.env.TEMPORIZADOR_MS ?? 5_000))
  async cancelarVencidas(): Promise<void> {
    await this.db.transaction(async (manager) => {
      const vencidas = await manager.find(Estancia, {
        where: {
          estado: 'SOLICITADA',
          fecha_limite_confirmacion: LessThan(new Date()),
        },
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
      });
      for (const estancia of vencidas) {
        await this.estancias.cancelar(manager, estancia, 'RESERVA_CANCELADA');
        await auditarEstancia(manager, {
          accion: 'RESERVA_CANCELADA',
          id_estancia: estancia.id_estancia,
          origen: 'SISTEMA',
        });
      }
    });
  }

  /** Nearest free spot to the block, in the caller's transaction. */
  async reservarCercano(manager: EntityManager, id_zona: string) {
    const cercanos = await this.mapa.puestosPorCercania(id_zona);
    return this.reservarPrimeroLibre(manager, cercanos);
  }

  /** The reservation time counts from the assignment (RF-17). */
  async limiteReserva(manager: EntityManager): Promise<Date> {
    const { minutos_reserva } = await manager.findOneByOrFail(Tarifa, {
      vigente_hasta: IsNull(),
    });
    return new Date(Date.now() + minutos_reserva * 60_000);
  }

  /**
   * Assignments run one at a time, so two drivers can never read the same spot
   * as free. The unique index on open stays is the second barrier (OBJ-03).
   */
  private async reservarPrimeroLibre(
    manager: EntityManager,
    cercanos: string[],
  ): Promise<string | undefined> {
    await bloquearAsignaciones(manager);
    const libres = await manager.find(Puesto, {
      select: { id_puesto: true },
      where: { estado: 'DISPONIBLE' },
    });
    const ids = new Set(libres.map((puesto) => puesto.id_puesto));
    const elegido = cercanos.find((id) => ids.has(id));
    if (elegido)
      await manager.update(Puesto, elegido, { estado: 'EN_RESERVA' });
    return elegido;
  }
}
