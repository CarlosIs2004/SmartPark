import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { RegistroAuditoria } from '../auditoria/registro-auditoria.entity';
import { Puesto } from '../mapa/entities/puesto.entity';
import { Estancia, MotivoCierre } from './entities/estancia.entity';
import { EstadoIncidencia, Incidencia } from './entities/incidencia.entity';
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

  /** Whether an open stay holds the spot, whatever its state on the map. */
  async tieneDueno(
    manager: EntityManager,
    id_puesto: string,
  ): Promise<boolean> {
    const abiertas = await manager.find(Estancia, {
      where: [
        { id_puesto_asignado: id_puesto },
        { id_puesto_ocupado: id_puesto },
      ].map((puesto) => ({
        ...puesto,
        estado: In(['SOLICITADA', 'ACTIVA', 'PAGADA']),
      })),
    });
    return abiertas.some((e) => this.puestoRetenido(e) === id_puesto);
  }

  /**
   * Closes what was open about where this vehicle is. Reports about the spot
   * itself stay open until the attendant solves them.
   */
  async resolverUbicacion(
    manager: EntityManager,
    id_estancia: string,
    solucion: string,
  ): Promise<void> {
    const abierta = { id_estancia, estado: Not<EstadoIncidencia>('RESUELTA') };
    await manager.update(
      Incidencia,
      [
        { ...abierta, origen: 'SISTEMA' },
        { ...abierta, tipo: 'UBICACION_NO_VALIDADA' },
      ],
      { estado: 'RESUELTA', solucion, fecha_resolucion: new Date() },
    );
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
    await this.resolverUbicacion(manager, id_estancia, 'El vehículo salió');
    await this.revocarAcceso(manager, id_estancia);
  }

  private async revocarAcceso(manager: EntityManager, id_estancia: string) {
    await manager.update(
      SesionQr,
      { id_estancia },
      { estado: 'REVOCADA', fecha_revocacion: new Date() },
    );
  }

  /** Last recorded actions, newest first (RNF-09). */
  async ultimasAcciones() {
    const { manager } = this.estancias;
    const registros = await manager.find(RegistroAuditoria, {
      order: { fecha_hora: 'DESC' },
      take: 50,
    });
    const afectadas = await this.estancias.findBy({
      id_estancia: In(registros.map((r) => r.id_afectado)),
    });
    const codigos = new Map(afectadas.map((e) => [e.id_estancia, e.codigo]));
    return registros.map((r) => ({
      id_registro: r.id_registro,
      accion: r.accion,
      detalle: r.detalle,
      origen: r.origen,
      id_usuario: r.id_usuario,
      codigo_estancia: codigos.get(r.id_afectado!) ?? null,
      fecha_hora: r.fecha_hora,
    }));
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
      es_contingencia: estancia.es_contingencia,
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
