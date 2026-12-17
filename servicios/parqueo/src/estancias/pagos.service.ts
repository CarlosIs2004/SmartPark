import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, IsNull, MoreThan } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditarEstancia } from '../auditoria/auditar';
import { MensualidadesService } from '../mensualidades/mensualidades.service';
import { calcularCobro, redondear } from './cobro';
import { PagoDto } from './dto/salida.dto';
import { Estancia } from './entities/estancia.entity';
import { Pago } from './entities/pago.entity';
import { Tarifa } from './entities/tarifa.entity';
import { EstanciasService } from './estancias.service';

const SIN_LIQUIDACION = {
  codigo: 'SIN_LIQUIDACION',
  message: 'Primero hay que calcular el valor a pagar',
};

@Injectable()
export class PagosService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
    private readonly mensualidades: MensualidadesService,
  ) {}

  /** Vehicles inside, for the payment and exit panels. */
  async estanciasDentro() {
    const dentro = await this.db.getRepository(Estancia).find({
      where: { estado: In(['ACTIVA', 'PAGADA']) },
      relations: {
        vehiculo: true,
        puesto_asignado: true,
        puesto_ocupado: true,
      },
      order: { fecha_hora_ingreso: 'ASC' },
    });
    const pagos = await this.db.getRepository(Pago).findBy({
      id_estancia: In(dentro.map((e) => e.id_estancia)),
    });
    const fines = await Promise.all(
      dentro.map((e) => this.mensualidades.finCobertura(this.db.manager, e)),
    );
    return dentro.map((e, i) => ({
      id_estancia: e.id_estancia,
      codigo: e.codigo,
      placa: e.vehiculo!.placa,
      es_provisional: e.vehiculo!.es_provisional,
      descripcion: e.vehiculo!.descripcion,
      estado: e.estado,
      ocupacion: e.ocupacion,
      puesto: (e.puesto_ocupado ?? e.puesto_asignado)?.codigo ?? null,
      fecha_hora_ingreso: e.fecha_hora_ingreso,
      pagado: sumar(pagos.filter((p) => p.id_estancia === e.id_estancia)),
      fecha_limite_salida: e.fecha_limite_salida,
      es_mensual: e.es_mensual,
      es_contingencia: e.es_contingencia,
      mensualidad_hasta: fines[i],
    }));
  }

  /** RF-09 and RN-08: what is owed now. Stops the time while it is collected. */
  async liquidar(id: string) {
    return this.db.transaction(async (manager) => {
      const estancia = await this.bloquearPorCobrar(manager, id);
      const ahora = new Date();
      if (
        estancia.estado === 'PAGADA' &&
        ahora <= estancia.fecha_limite_salida!
      ) {
        throw new ConflictException({
          codigo: 'YA_PAGADA',
          message: 'La estancia ya está pagada',
        });
      }
      await manager.update(Estancia, id, { fecha_hora_corte: ahora });
      const { tarifa, ...cobro } = await this.calcular(
        manager,
        estancia,
        ahora,
      );
      return {
        ...cobro,
        valor_fraccion: tarifa.valor_fraccion,
        minutos_fraccion: tarifa.minutos_fraccion,
        fecha_hora_corte: ahora,
      };
    });
  }

  /** RF-10: the attendant confirms the exact amount was paid. */
  async confirmar(id: string, dto: PagoDto, encargado: Encargado) {
    await this.db.transaction(async (manager) => {
      const estancia = await this.bloquearPorCobrar(manager, id);
      const corte = estancia.fecha_hora_corte;
      if (!corte) throw new ConflictException(SIN_LIQUIDACION);
      const { tarifa, minutos, pendiente } = await this.calcular(
        manager,
        estancia,
        corte,
      );
      // The grace period counts from the cut, so an old one would leave no time.
      const limite = new Date(corte.getTime() + tarifa.minutos_gracia * 60_000);
      if (limite < new Date()) throw new ConflictException(SIN_LIQUIDACION);
      if (dto.monto !== pendiente) {
        throw new ConflictException({
          codigo: 'MONTO_NO_COINCIDE',
          message: `El valor a pagar es ${pendiente.toFixed(2)}`,
        });
      }
      await manager.insert(Pago, {
        id_estancia: id,
        id_tarifa: tarifa.id_tarifa,
        minutos_cobrados: minutos,
        monto: dto.monto,
        metodo: dto.metodo,
        referencia: dto.referencia ?? null,
      });
      await manager.update(Estancia, id, {
        estado: 'PAGADA',
        fecha_hora_corte: null,
        fecha_limite_salida: limite,
      });
      await auditarEstancia(manager, {
        accion: 'PAGO_CONFIRMADO',
        id_estancia: id,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: `USD ${dto.monto.toFixed(2)}, ${dto.metodo}`,
      });
    });
    return this.estancias.ver(id);
  }

  /** Locks a stay inside that no monthly pass covers now. */
  private async bloquearPorCobrar(manager: EntityManager, id: string) {
    const estancia = await this.estancias.bloquear(manager, id);
    if (!['ACTIVA', 'PAGADA'].includes(estancia.estado)) {
      throw new ConflictException('El vehículo no está en el parqueadero');
    }
    const fin = await this.mensualidades.finCobertura(manager, estancia);
    if (fin && fin > new Date()) {
      throw new ConflictException({
        codigo: 'MENSUALIDAD_VIGENTE',
        message: 'La mensualidad cubre esta estancia',
      });
    }
    return estancia;
  }

  /**
   * Always from the entry time, or from the end of the monthly pass that covered
   * it (RN-11). What was already paid is subtracted (RN-08).
   */
  private async calcular(
    manager: EntityManager,
    estancia: Estancia,
    corte: Date,
  ) {
    // The rate in force at the cut: a later change does not alter the amount
    // the attendant already told the driver.
    const tarifa = await manager.findOneOrFail(Tarifa, {
      where: [{ vigente_hasta: IsNull() }, { vigente_hasta: MoreThan(corte) }],
      order: { vigente_desde: 'ASC' },
    });
    const ingreso = estancia.fecha_hora_ingreso!;
    const fin = await this.mensualidades.finCobertura(manager, estancia);
    const desde = fin && fin > ingreso ? fin : ingreso;
    const cobro = calcularCobro(desde, corte, tarifa);
    const pagado = sumar(
      await manager.findBy(Pago, { id_estancia: estancia.id_estancia }),
    );
    const pendiente = Math.max(0, redondear(cobro.total - pagado));
    return { ...cobro, pagado, pendiente, tarifa };
  }
}

const sumar = (pagos: Pago[]) =>
  redondear(pagos.reduce((total, pago) => total + pago.monto, 0));
