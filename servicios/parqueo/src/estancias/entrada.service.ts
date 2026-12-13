import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { generarTokenQr, resumenToken } from '../acceso/token-qr';
import { auditarEstancia } from '../auditoria/auditar';
import { Puesto } from '../mapa/entities/puesto.entity';
import { Estancia } from './entities/estancia.entity';
import { SesionQr } from './entities/sesion-qr.entity';
import { Vehiculo } from './entities/vehiculo.entity';
import { EstanciasService } from './estancias.service';
import { normalizarPlaca } from './placa';

const PLACA_EN_USO = 'La placa ya tiene una estancia en curso';

@Injectable()
export class EntradaService {
  constructor(
    private readonly db: DataSource,
    private readonly estancias: EstanciasService,
  ) {}

  /** RF-01: opens a request from a plate reading at the entrance. */
  async registrarLectura(lectura: string, encargado: Encargado) {
    const placa = normalizarPlaca(lectura);
    const id = await this.enTransaccion(async (manager) => {
      const id_vehiculo = placa && (await this.vehiculoLibre(manager, placa));
      const { identifiers } = await manager.insert(Estancia, {
        placa_leida: lectura.trim().toUpperCase(),
        id_vehiculo,
        estado: placa ? 'SOLICITADA' : 'EN_ESPERA',
      });
      const id_estancia: string = identifiers[0].id_estancia;
      if (placa) await this.cerrarSiEstaLleno(manager, id_estancia);
      await auditarEstancia(manager, {
        accion: 'LECTURA_PLACA_ENTRADA',
        id_estancia,
        origen: 'SIMULADO',
        id_usuario: encargado.id_usuario,
        detalle: `Lectura: ${lectura}`,
      });
      return id_estancia;
    });
    return this.estancias.ver(id);
  }

  /** Requests waiting for the attendant to confirm the plate. */
  async enEspera() {
    const pendientes = await this.db.getRepository(Estancia).find({
      where: { estado: 'EN_ESPERA' },
      order: { fecha_hora_solicitud: 'ASC' },
    });
    return pendientes.map((e) => ({
      id_estancia: e.id_estancia,
      codigo: e.codigo,
      placa_leida: e.placa_leida,
      fecha_hora_solicitud: e.fecha_hora_solicitud,
    }));
  }

  corregirPlaca(id: string, texto: string, encargado: Encargado) {
    const placa = normalizarPlaca(texto);
    if (!placa) throw new BadRequestException('Placa inválida');
    return this.resolverEspera(id, encargado, 'CORRECCION_PLACA', (manager) =>
      this.vehiculoLibre(manager, placa).then((id_vehiculo) => ({
        id_vehiculo,
        placa,
      })),
    );
  }

  /** Vehicle without a plate: gets an SP-number and a description. */
  asignarProvisional(id: string, descripcion: string, encargado: Encargado) {
    return this.resolverEspera(
      id,
      encargado,
      'PLACA_PROVISIONAL',
      async (manager) => {
        const [{ numero }] = await manager.query(
          `SELECT nextval('vehiculo_provisional_seq') AS numero`,
        );
        const placa = `SP-${numero}`;
        const { identifiers } = await manager.insert(Vehiculo, {
          placa,
          es_provisional: true,
          descripcion,
        });
        return { id_vehiculo: identifiers[0].id_vehiculo as string, placa };
      },
    );
  }

  /** «Esta no es mi placa»: pauses the request until the attendant fixes it. */
  async rechazarPlaca(id: string, encargado?: Encargado) {
    await this.enTransaccion(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (estancia.estado !== 'SOLICITADA' || estancia.id_puesto_asignado) {
        throw new ConflictException('La placa ya no se puede rechazar');
      }
      await manager.update(Estancia, id, {
        estado: 'EN_ESPERA',
        id_vehiculo: null,
      });
      await auditarEstancia(manager, {
        accion: 'PLACA_RECHAZADA',
        id_estancia: id,
        origen: encargado ? 'ENCARGADO' : 'CONDUCTOR',
        id_usuario: encargado?.id_usuario,
      });
    });
    return this.estancias.ver(id);
  }

  /** RF-03: new token for the QR. It replaces any QR not scanned yet. */
  async emitirQr(id: string): Promise<{ token: string }> {
    const token = generarTokenQr();
    await this.enTransaccion(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      const sesion = await manager.findOneBy(SesionQr, { id_estancia: id });
      if (estancia.estado !== 'SOLICITADA' || sesion?.estado === 'ABIERTA') {
        throw new ConflictException('La solicitud no admite un QR nuevo');
      }
      await manager.upsert(
        SesionQr,
        {
          id_estancia: id,
          token_hash: resumenToken(token),
          fecha_creacion: new Date(),
        },
        ['id_estancia'],
      );
    });
    return { token };
  }

  /** The driver scanned the QR: the temporary session starts. */
  async abrirSesion(token: string | null) {
    const sesiones = this.db.getRepository(SesionQr);
    const sesion =
      token && (await sesiones.findOneBy({ token_hash: resumenToken(token) }));
    if (!sesion || sesion.estado === 'REVOCADA') {
      throw new UnauthorizedException('Acceso no válido');
    }
    // The condition keeps a session revoked meanwhile from opening again.
    const { id_sesion } = sesion;
    await sesiones.update(
      { id_sesion, estado: 'EMITIDA' },
      { estado: 'ABIERTA' },
    );
    if (!(await sesiones.existsBy({ id_sesion, estado: 'ABIERTA' }))) {
      throw new UnauthorizedException('Acceso no válido');
    }
    return this.estancias.ver(sesion.id_estancia);
  }

  private async resolverEspera(
    id: string,
    encargado: Encargado,
    accion: string,
    identificar: (
      manager: EntityManager,
    ) => Promise<{ id_vehiculo: string; placa: string }>,
  ) {
    await this.enTransaccion(async (manager) => {
      const estancia = await this.estancias.bloquear(manager, id);
      if (estancia.estado !== 'EN_ESPERA') {
        throw new ConflictException('La solicitud no espera una corrección');
      }
      const { id_vehiculo, placa } = await identificar(manager);
      await manager.update(Estancia, id, { id_vehiculo, estado: 'SOLICITADA' });
      await this.cerrarSiEstaLleno(manager, id);
      await auditarEstancia(manager, {
        accion,
        id_estancia: id,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: `${estancia.placa_leida} -> ${placa}`,
      });
    });
    return this.estancias.ver(id);
  }

  /**
   * Finds or registers the vehicle. A previous request that never got a spot is
   * replaced; any other open stay blocks the plate.
   */
  private async vehiculoLibre(
    manager: EntityManager,
    placa: string,
  ): Promise<string> {
    const [{ id_vehiculo }] = await manager.query(
      `INSERT INTO vehiculo (placa) VALUES ($1)
       ON CONFLICT (placa) DO UPDATE SET placa = EXCLUDED.placa
       RETURNING id_vehiculo`,
      [placa],
    );
    const sinPuesto = await manager.findOne(Estancia, {
      where: {
        id_vehiculo,
        estado: 'SOLICITADA',
        id_puesto_asignado: IsNull(),
      },
      lock: { mode: 'pessimistic_write' },
    });
    if (sinPuesto) {
      await this.estancias.cancelar(manager, sinPuesto, 'REEMPLAZADA');
    }
    return id_vehiculo;
  }

  private async cerrarSiEstaLleno(manager: EntityManager, id: string) {
    if (await manager.existsBy(Puesto, { estado: 'DISPONIBLE' })) return;
    const estancia = await manager.findOneByOrFail(Estancia, {
      id_estancia: id,
    });
    await this.estancias.cancelar(manager, estancia, 'PARQUEADERO_LLENO');
  }

  /** The unique index is the final word on one open stay per vehicle. */
  private async enTransaccion<T>(
    accion: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.db.transaction(accion);
    } catch (error) {
      const { constraint } = error as { constraint?: string };
      if (constraint === 'uq_estancia_abierta_vehiculo') {
        throw new ConflictException(PLACA_EN_USO);
      }
      throw error;
    }
  }
}
