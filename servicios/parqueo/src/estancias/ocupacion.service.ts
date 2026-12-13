import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { DataSource, EntityManager, In, LessThan } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditarEstancia } from '../auditoria/auditar';
import { Puesto } from '../mapa/entities/puesto.entity';
import { bloquearAsignaciones } from './candado-asignacion';
import { ConfirmacionOcupacion } from './entities/confirmacion-ocupacion.entity';
import { Estancia } from './entities/estancia.entity';
import { Incidencia, TipoIncidencia } from './entities/incidencia.entity';
import { UbicacionTemporal } from './entities/ubicacion-temporal.entity';
import { EstanciasService } from './estancias.service';
import {
  evaluarUbicacion,
  Lectura,
  MotivoUbicacion,
  SEGUNDOS_QUIETO,
  siguienteUbicacion,
} from './ubicacion';

const TIEMPO_VENCIDO = {
  codigo: 'OCUPACION_NO_CONFIRMADA',
  message: 'Terminó el tiempo para confirmar; el encargado se acercará',
};
const PUESTO_NO_DISPONIBLE = {
  codigo: 'PUESTO_NO_DISPONIBLE',
  message: 'El puesto no está disponible',
};
const MENSAJES: Record<MotivoUbicacion, string> = {
  SIN_UBICACION: 'No hay una ubicación reciente',
  PRECISION_INSUFICIENTE: 'La ubicación no es lo bastante precisa',
  FUERA_DEL_RADIO: 'La ubicación no corresponde al puesto',
  EN_MOVIMIENTO: 'El vehículo debe estar quieto un minuto',
};

@Injectable()
export class OcupacionService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
  ) {}

  /** Stores the reading and says whether «Estacioné aquí» can be enabled. */
  async registrarUbicacion(id: string, lectura: Lectura, codigo?: string) {
    return this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      this.exigirPendiente(estancia);
      const puesto = await this.buscarPuesto(manager, estancia, codigo);
      const ahora = new Date();
      const previa = await manager.findOneBy(UbicacionTemporal, {
        id_estancia: id,
      });
      const ubicacion = siguienteUbicacion(previa, lectura, ahora);
      await manager.upsert(
        UbicacionTemporal,
        { id_estancia: id, ...ubicacion },
        ['id_estancia'],
      );
      const evaluacion = evaluarUbicacion(ubicacion, puesto, ahora);
      return {
        puesto: puesto.codigo,
        puede_confirmar: evaluacion.motivo === null,
        segundos_requeridos: SEGUNDOS_QUIETO,
        ...evaluacion,
      };
    });
  }

  /** RF-16 and RF-18: «Estacioné aquí», in the assigned spot or another one. */
  async confirmar(id: string, codigo?: string) {
    const rechazo = await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      this.exigirPendiente(estancia);
      if (estancia.fecha_limite_confirmacion! <= new Date()) {
        await this.marcarNoConfirmada(manager, estancia);
        return TIEMPO_VENCIDO;
      }
      const puesto = await this.buscarPuesto(manager, estancia, codigo);
      const ubicacion = await manager.findOneBy(UbicacionTemporal, {
        id_estancia: id,
      });
      const { motivo } = evaluarUbicacion(ubicacion, puesto, new Date());
      if (motivo) return { codigo: motivo, message: MENSAJES[motivo] };

      if (!(await this.ocupar(manager, estancia, puesto.id_puesto))) {
        await this.alertar(
          manager,
          id,
          puesto.id_puesto,
          'PUESTO_NO_DISPONIBLE',
        );
        return PUESTO_NO_DISPONIBLE;
      }
      await manager.insert(ConfirmacionOcupacion, {
        id_estancia: id,
        id_puesto: puesto.id_puesto,
        metodo: 'UBICACION',
        precision_m: ubicacion!.precision_m,
        dentro_radio: true,
      });
      await auditarEstancia(manager, {
        accion: 'CONFIRMACION_OCUPACION',
        id_estancia: id,
        origen: 'CONDUCTOR',
        detalle: `Puesto ${puesto.codigo}, ubicación simulada`,
      });
      return null;
    });
    // Thrown after the commit: the alert and the expiry have to be kept.
    if (rechazo) throw new ConflictException(rechazo);
    return this.estancias.ver(id);
  }

  /** RN-01 and RN-04: the attendant checked the vehicle at the spot. */
  async confirmarManual(id: string, codigo: string, encargado: Encargado) {
    await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (!['ACTIVA', 'PAGADA'].includes(estancia.estado)) {
        throw new ConflictException('El vehículo no está en el parqueadero');
      }
      const puesto = await this.buscarPuesto(manager, estancia, codigo);
      if (!(await this.ocupar(manager, estancia, puesto.id_puesto))) {
        throw new ConflictException(PUESTO_NO_DISPONIBLE);
      }
      await manager.insert(ConfirmacionOcupacion, {
        id_estancia: id,
        id_puesto: puesto.id_puesto,
        metodo: 'MANUAL',
      });
      await manager.update(
        Incidencia,
        { id_estancia: id, estado: 'PENDIENTE', origen: 'SISTEMA' },
        { estado: 'RESUELTA', fecha_resolucion: new Date() },
      );
      await auditarEstancia(manager, {
        accion: 'CONFIRMACION_MANUAL',
        id_estancia: id,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: `Puesto ${puesto.codigo}`,
      });
    });
    return this.estancias.ver(id);
  }

  async incidenciasPendientes() {
    const pendientes = await this.db.getRepository(Incidencia).find({
      where: { estado: 'PENDIENTE' },
      relations: { puesto: true, estancia: { vehiculo: true } },
      order: { fecha_reporte: 'ASC' },
    });
    return pendientes.map((i) => ({
      id_incidencia: i.id_incidencia,
      tipo: i.tipo,
      id_estancia: i.id_estancia,
      codigo_estancia: i.estancia.codigo,
      placa: i.estancia.vehiculo?.placa ?? null,
      puesto: i.puesto.codigo,
      observacion: i.observacion,
      fecha_reporte: i.fecha_reporte,
    }));
  }

  /** RF-17: frees the spots nobody confirmed in time. */
  @Interval(5_000)
  async liberarNoConfirmadas(): Promise<void> {
    await this.db.transaction(async (manager) => {
      const vencidas = await manager.find(Estancia, {
        where: {
          estado: In(['ACTIVA', 'PAGADA']),
          ocupacion: 'PENDIENTE',
          fecha_limite_confirmacion: LessThan(new Date()),
        },
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
      });
      for (const estancia of vencidas) {
        await this.marcarNoConfirmada(manager, estancia);
      }
    });
  }

  private exigirPendiente(estancia: Estancia) {
    if (estancia.estado !== 'ACTIVA' || estancia.ocupacion !== 'PENDIENTE') {
      throw new ConflictException('La estancia no espera una confirmación');
    }
  }

  private async buscarPuesto(
    manager: EntityManager,
    estancia: Estancia,
    codigo?: string,
  ): Promise<Puesto> {
    const puesto = await manager.findOneBy(
      Puesto,
      codigo ? { codigo } : { id_puesto: estancia.id_puesto_asignado! },
    );
    if (!puesto) throw new NotFoundException('Puesto no encontrado');
    return puesto;
  }

  /**
   * Moves the stay to the spot and frees the one it held. Returns false when
   * the spot belongs to another stay.
   */
  private async ocupar(
    manager: EntityManager,
    estancia: Estancia,
    id_puesto: string,
  ): Promise<boolean> {
    const actual = this.estancias.puestoRetenido(estancia);
    if (id_puesto !== actual) {
      await bloquearAsignaciones(manager);
      if (
        !(await manager.existsBy(Puesto, { id_puesto, estado: 'DISPONIBLE' }))
      ) {
        return false;
      }
      if (actual)
        await manager.update(Puesto, actual, { estado: 'DISPONIBLE' });
    }
    await manager.update(Puesto, id_puesto, { estado: 'OCUPADO' });
    await manager.update(Estancia, estancia.id_estancia, {
      id_puesto_ocupado: id_puesto,
      ocupacion: 'CONFIRMADA',
    });
    await manager.delete(UbicacionTemporal, estancia.id_estancia);
    return true;
  }

  private async marcarNoConfirmada(manager: EntityManager, estancia: Estancia) {
    const { id_estancia } = estancia;
    const id_puesto = estancia.id_puesto_asignado!;
    await manager.update(Estancia, id_estancia, { ocupacion: 'NO_CONFIRMADA' });
    await manager.update(Puesto, id_puesto, { estado: 'DISPONIBLE' });
    await manager.delete(UbicacionTemporal, id_estancia);
    await this.alertar(
      manager,
      id_estancia,
      id_puesto,
      'OCUPACION_NO_CONFIRMADA',
    );
    await auditarEstancia(manager, {
      accion: 'OCUPACION_NO_CONFIRMADA',
      id_estancia,
      origen: 'SISTEMA',
    });
  }

  private async alertar(
    manager: EntityManager,
    id_estancia: string,
    id_puesto: string,
    tipo: TipoIncidencia,
  ) {
    await manager
      .createQueryBuilder()
      .insert()
      .into(Incidencia)
      .values({ id_estancia, id_puesto, tipo, origen: 'SISTEMA' })
      .orIgnore() // already pending for the attendant
      .execute();
  }
}
