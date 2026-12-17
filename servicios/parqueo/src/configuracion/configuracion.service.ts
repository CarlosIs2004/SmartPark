import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { Encargado } from '../acceso/encargado.guard';
import { auditar } from '../auditoria/auditar';
import { Tarifa } from '../estancias/entities/tarifa.entity';
import { MapaService } from '../mapa/mapa.service';
import { ConfiguracionDto } from './configuracion.dto';

@Injectable()
export class ConfiguracionService {
  constructor(
    private readonly db: DataSource,
    private readonly mapa: MapaService,
  ) {}

  ver() {
    return this.leer(this.db.manager);
  }

  /**
   * Past rates are kept: payments point to the one they were charged with. Each
   * change closes the rate in force and opens a new one.
   */
  async cambiar(dto: ConfiguracionDto, encargado: Encargado) {
    const cambios = Object.entries(dto).filter(([, v]) => v !== undefined);
    if (!cambios.length) throw new BadRequestException('No hay cambios');

    return this.db.transaction(async (manager) => {
      // Two changes at once would both start from the same values. Reads go on.
      await manager.query('LOCK TABLE tarifa IN SHARE ROW EXCLUSIVE MODE');
      const previa = await this.leer(manager);
      const nueva = { ...previa, ...Object.fromEntries(cambios) };
      const { radio_validacion_m, ...valores } = nueva;

      const ahora = new Date();
      await manager.update(
        Tarifa,
        { vigente_hasta: IsNull() },
        { vigente_hasta: ahora },
      );
      const { identifiers } = await manager.insert(Tarifa, {
        ...valores,
        vigente_desde: ahora,
      });
      await this.mapa.fijarRadio(manager, radio_validacion_m);
      await auditar(manager, {
        accion: 'CONFIGURACION_CAMBIADA',
        entidad_afectada: 'TARIFA',
        id_afectado: identifiers[0].id_tarifa,
        origen: 'ENCARGADO',
        id_usuario: encargado.id_usuario,
        detalle: cambios
          .map(([k, v]) => `${k}: ${previa[k as keyof typeof previa]} -> ${v}`)
          .join(', '),
      });
      return nueva;
    });
  }

  private async leer(manager: EntityManager) {
    const tarifa = await manager.findOneByOrFail(Tarifa, {
      vigente_hasta: IsNull(),
    });
    return {
      valor_fraccion: tarifa.valor_fraccion,
      minutos_fraccion: tarifa.minutos_fraccion,
      valor_mensualidad: tarifa.valor_mensualidad,
      minutos_reserva: tarifa.minutos_reserva,
      minutos_gracia: tarifa.minutos_gracia,
      radio_validacion_m: await this.mapa.radio(manager),
    };
  }
}
