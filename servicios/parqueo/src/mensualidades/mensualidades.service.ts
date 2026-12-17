import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DataSource,
  EntityManager,
  IsNull,
  LessThanOrEqual,
  MoreThan,
} from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { consultarIdentidad } from '../acceso/identidad';
import { auditar } from '../auditoria/auditar';
import { Estancia } from '../estancias/entities/estancia.entity';
import { Tarifa } from '../estancias/entities/tarifa.entity';
import { normalizarPlaca } from '../estancias/placa';
import { registrarVehiculo } from '../estancias/vehiculos';
import { MensualidadDto } from './mensualidad.dto';
import { Mensualidad } from './mensualidad.entity';

interface Cuenta {
  id_usuario: string;
  username: string;
  correo_verificado: boolean;
}

@Injectable()
export class MensualidadesService {
  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
  ) {}

  /** RF-21: one month from the payment, only for verified accounts. */
  async registrar(
    dto: MensualidadDto,
    encargado: Encargado,
    authorization: string,
  ) {
    const placa = normalizarPlaca(dto.placa);
    if (!placa) throw new BadRequestException('Placa inválida');
    const cuenta = await this.cuentaVerificada(dto.username, authorization);

    const id = await this.db.transaction(async (manager) => {
      const id_vehiculo = await registrarVehiculo(manager, placa);
      const fin = await this.finVigencia(manager, id_vehiculo);
      if (fin && fin > new Date()) {
        throw new ConflictException({
          codigo: 'MENSUALIDAD_VIGENTE',
          message: 'La placa ya tiene una mensualidad vigente',
        });
      }
      const { valor_mensualidad } = await manager.findOneByOrFail(Tarifa, {
        vigente_hasta: IsNull(),
      });
      // PostgreSQL adds the month: 31 January ends on the last day of February.
      const [{ inicio, fin: fecha_fin }] = await manager.query(
        `SELECT now() AS inicio, now() + interval '1 month' AS fin`,
      );
      const { identifiers } = await manager.insert(Mensualidad, {
        id_vehiculo,
        id_usuario: cuenta.id_usuario,
        username: cuenta.username,
        fecha_inicio: inicio,
        fecha_fin,
        valor: valor_mensualidad,
        metodo_pago: dto.metodo,
        referencia: dto.referencia ?? null,
      });
      const id_mensualidad: string = identifiers[0].id_mensualidad;
      await auditar(manager, {
        accion: 'MENSUALIDAD_REGISTRADA',
        entidad_afectada: 'MENSUALIDAD',
        id_afectado: id_mensualidad,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: `${placa}, USD ${valor_mensualidad.toFixed(2)}, ${dto.metodo}`,
      });
      return id_mensualidad;
    });
    const [registrada] = await this.buscar({ id_mensualidad: id });
    return registrada;
  }

  listar() {
    return this.buscar({});
  }

  /** Passes of one account, for the driver (P-00). */
  deUsuario(id_usuario: string) {
    return this.buscar({ id_usuario });
  }

  /** Whether the vehicle had a pass in force at that moment (RF-22). */
  cubre(
    manager: EntityManager,
    id_vehiculo: string,
    fecha: Date,
  ): Promise<boolean> {
    return manager.existsBy(Mensualidad, {
      id_vehiculo,
      fecha_inicio: LessThanOrEqual(fecha),
      fecha_fin: MoreThan(fecha),
    });
  }

  /** End of the last pass of the vehicle, or null when it never had one. */
  async finVigencia(
    manager: EntityManager,
    id_vehiculo: string,
  ): Promise<Date | null> {
    const ultima = await manager.findOne(Mensualidad, {
      where: { id_vehiculo },
      order: { fecha_fin: 'DESC' },
    });
    return ultima?.fecha_fin ?? null;
  }

  /** Until when a pass covers the stay: null when it came in without one. */
  async finCobertura(
    manager: EntityManager,
    estancia: Estancia,
  ): Promise<Date | null> {
    if (!estancia.es_mensual) return null;
    return this.finVigencia(manager, estancia.id_vehiculo!);
  }

  private async buscar(where: {
    id_mensualidad?: string;
    id_usuario?: string;
  }) {
    const mensualidades = await this.db.getRepository(Mensualidad).find({
      where,
      relations: { vehiculo: true },
      order: { fecha_fin: 'DESC' },
    });
    const ahora = new Date();
    return mensualidades.map((m) => ({
      id_mensualidad: m.id_mensualidad,
      placa: m.vehiculo.placa,
      username: m.username,
      valor: m.valor,
      fecha_inicio: m.fecha_inicio,
      fecha_fin: m.fecha_fin,
      vigente: m.fecha_fin > ahora,
    }));
  }

  private async cuentaVerificada(username: string, authorization: string) {
    const cuentas = await consultarIdentidad<Cuenta[]>(
      this.config,
      '/auth/admin/usuarios',
      authorization,
    );
    const cuenta = cuentas.find((c) => c.username === username);
    if (!cuenta) throw new NotFoundException('Cuenta no encontrada');
    if (!cuenta.correo_verificado) {
      throw new ConflictException({
        codigo: 'CUENTA_NO_VERIFICADA',
        message: 'La cuenta todavía no está verificada',
      });
    }
    return cuenta;
  }
}
