import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, FindOptionsWhere, In, Not } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditar, auditarEstancia } from '../auditoria/auditar';
import { Puesto } from '../mapa/entities/puesto.entity';
import { bloquearAsignaciones } from './candado-asignacion';
import { NovedadDto } from './dto/novedad.dto';
import { Estancia } from './entities/estancia.entity';
import { EstadoIncidencia, Incidencia } from './entities/incidencia.entity';
import { UbicacionTemporal } from './entities/ubicacion-temporal.entity';
import { EstanciasService } from './estancias.service';
import { ReservasService } from './reservas.service';

/** Reports of the driver and alerts of the system, for the attendant (RF-23). */
@Injectable()
export class NovedadesService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
    private readonly reservas: ReservasService,
  ) {}

  async reportar(id: string, dto: NovedadDto) {
    const id_incidencia = await this.db.transaction(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (!['ACTIVA', 'PAGADA'].includes(estancia.estado)) {
        throw new ConflictException('El vehículo no está en el parqueadero');
      }
      const id_puesto =
        estancia.id_puesto_ocupado ?? estancia.id_puesto_asignado!;
      if (
        dto.codigo_puesto &&
        !(await manager.existsBy(Puesto, {
          id_puesto,
          codigo: dto.codigo_puesto,
        }))
      ) {
        throw new ConflictException({
          codigo: 'PUESTO_CAMBIADO',
          message: 'Ese ya no es su puesto',
        });
      }
      const { identifiers } = await manager.insert(Incidencia, {
        id_estancia: id,
        id_puesto,
        origen: 'CONDUCTOR',
        tipo: dto.tipo,
        observacion: dto.observacion,
      });
      // Once the spot is settled, a report is only information to review.
      if (estancia.ocupacion === 'PENDIENTE') {
        if (dto.tipo === 'PUESTO_OCUPADO') {
          await this.cambiarPuesto(manager, estancia);
        }
        if (dto.tipo === 'UBICACION_NO_VALIDADA') {
          // RN-04, RN-12: without a time limit, the timer never frees the spot.
          await manager.update(Estancia, id, {
            fecha_limite_confirmacion: null,
          });
        }
      }
      await auditarEstancia(manager, {
        accion: 'NOVEDAD_REPORTADA',
        id_estancia: id,
        origen: 'CONDUCTOR',
        detalle: dto.tipo,
      });
      return identifiers[0].id_incidencia as string;
    });
    const [novedad] = await this.buscar({ id_incidencia });
    return { novedad, estancia: await this.estancias.ver(id) };
  }

  deEstancia(id_estancia: string) {
    return this.buscar({ id_estancia, origen: 'CONDUCTOR' });
  }

  abiertas() {
    return this.buscar({ estado: Not<EstadoIncidencia>('RESUELTA') });
  }

  revisar(id: string, encargado: Encargado) {
    return this.cambiarEstado(id, 'PENDIENTE', async (manager) => {
      await manager.update(Incidencia, id, { estado: 'EN_REVISION' });
      await this.auditar(manager, 'INCIDENCIA_EN_REVISION', id, encargado);
    });
  }

  resolver(id: string, solucion: string, encargado: Encargado) {
    return this.cambiarEstado(id, undefined, async (manager, incidencia) => {
      await manager.update(Incidencia, id, {
        estado: 'RESUELTA',
        solucion,
        fecha_resolucion: new Date(),
      });
      if (incidencia.tipo === 'PUESTO_OCUPADO') {
        await this.liberarSinDueno(manager, incidencia.id_puesto);
      }
      if (incidencia.tipo === 'UBICACION_NO_VALIDADA') {
        await this.reanudarReserva(manager, incidencia.id_estancia);
      }
      await this.auditar(
        manager,
        'INCIDENCIA_RESUELTA',
        id,
        encargado,
        solucion,
      );
    });
  }

  /**
   * RN-03: another vehicle is in the assigned spot. The driver gets the next
   * nearest one with a new time limit, and nobody else is sent to the old one.
   */
  private async cambiarPuesto(manager: EntityManager, estancia: Estancia) {
    const { id_estancia } = estancia;
    const id_puesto = await this.reservas.reservarCercano(
      manager,
      estancia.id_zona_destino!,
    );
    await manager.update(Puesto, estancia.id_puesto_asignado!, {
      estado: 'OCUPADO',
    });
    await manager.delete(UbicacionTemporal, id_estancia);
    await manager.update(
      Estancia,
      id_estancia,
      id_puesto
        ? {
            id_puesto_asignado: id_puesto,
            fecha_limite_confirmacion:
              await this.reservas.limiteReserva(manager),
          }
        : { ocupacion: 'NO_CONFIRMADA' }, // no spot left: the attendant decides
    );
  }

  /** The other vehicle left, or the attendant registered it somewhere else. */
  private async liberarSinDueno(manager: EntityManager, id_puesto: string) {
    await bloquearAsignaciones(manager);
    if (await this.estancias.tieneDueno(manager, id_puesto)) return;
    await manager.update(Puesto, id_puesto, { estado: 'DISPONIBLE' });
  }

  /** Reviewed but not confirmed: the driver gets the reservation time again. */
  private async reanudarReserva(manager: EntityManager, id_estancia: string) {
    const enEspera = await manager.existsBy(Incidencia, {
      id_estancia,
      tipo: 'UBICACION_NO_VALIDADA',
      estado: Not<EstadoIncidencia>('RESUELTA'),
    });
    if (enEspera) return;
    await manager.update(
      Estancia,
      {
        id_estancia,
        ocupacion: 'PENDIENTE',
        estado: In(['ACTIVA', 'PAGADA']),
      },
      { fecha_limite_confirmacion: await this.reservas.limiteReserva(manager) },
    );
  }

  private async cambiarEstado(
    id: string,
    desde: EstadoIncidencia | undefined,
    cambio: (manager: EntityManager, incidencia: Incidencia) => Promise<void>,
  ) {
    await this.db.transaction(async (manager) => {
      const where = { id_incidencia: id };
      const previa = await manager.findOneBy(Incidencia, where);
      if (!previa) throw new NotFoundException('Incidencia no encontrada');
      // Same order as every other operation: first the stay, then its records.
      await this.estancias.bloquear(manager, previa.id_estancia);
      const incidencia = await manager.findOneByOrFail(Incidencia, where);
      if (
        incidencia.estado === 'RESUELTA' ||
        (desde && incidencia.estado !== desde)
      ) {
        throw new ConflictException('La incidencia ya cambió de estado');
      }
      await cambio(manager, incidencia);
    });
    const [incidencia] = await this.buscar({ id_incidencia: id });
    return incidencia;
  }

  private auditar(
    manager: EntityManager,
    accion: string,
    id_afectado: string,
    encargado: Encargado,
    detalle?: string,
  ) {
    return auditar(manager, {
      accion,
      entidad_afectada: 'INCIDENCIA',
      id_afectado,
      origen: 'ENCARGADO',
      id_usuario: encargado.id_usuario,
      detalle,
    });
  }

  private async buscar(where: FindOptionsWhere<Incidencia>) {
    const incidencias = await this.db.getRepository(Incidencia).find({
      where,
      relations: { puesto: true, estancia: { vehiculo: true } },
      order: { fecha_reporte: 'ASC' },
    });
    return incidencias.map((i) => ({
      id_incidencia: i.id_incidencia,
      origen: i.origen,
      tipo: i.tipo,
      estado: i.estado,
      id_estancia: i.id_estancia,
      codigo_estancia: i.estancia.codigo,
      placa: i.estancia.vehiculo?.placa ?? null,
      puesto: i.puesto.codigo,
      observacion: i.observacion,
      solucion: i.solucion,
      fecha_reporte: i.fecha_reporte,
      fecha_resolucion: i.fecha_resolucion,
    }));
  }
}
