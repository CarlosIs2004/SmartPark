import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Cercania } from './entities/cercania.entity';
import { EstadoPuesto, Puesto } from './entities/puesto.entity';
import { Zona } from './entities/zona.entity';

@Injectable()
export class MapaService {
  constructor(
    @InjectRepository(Zona) private readonly zonas: Repository<Zona>,
    @InjectRepository(Puesto) private readonly puestos: Repository<Puesto>,
    @InjectRepository(Cercania)
    private readonly cercanias: Repository<Cercania>,
  ) {}

  /**
   * Spot ids ordered from nearest to farthest from a destination, whatever their
   * state. Empty when the zone is not a destination.
   */
  async puestosPorCercania(id_zona: string): Promise<string[]> {
    const filas = await this.cercanias.find({
      where: { id_zona },
      order: { orden: 'ASC' },
    });
    return filas.map((fila) => fila.id_puesto);
  }

  /** Location radius of the spots. The attendant sets one value for all. */
  async radio(manager: EntityManager): Promise<number> {
    return (await manager.maximum(Puesto, 'radio_validacion_m'))!;
  }

  async fijarRadio(manager: EntityManager, metros: number): Promise<void> {
    await manager.update(
      Puesto,
      { radio_validacion_m: Not(metros) },
      { radio_validacion_m: metros },
    );
  }

  /** Parking plan with the current state of every spot. Holds no driver data. */
  async obtener() {
    const [zonas, puestos] = await Promise.all([
      this.zonas.find({
        where: { estado: 'ACTIVA' },
        order: { nombre: 'ASC' },
      }),
      this.puestos.find({
        relations: { zona: true },
        order: { codigo: 'ASC' },
      }),
    ]);

    const resumen: Record<EstadoPuesto, number> = {
      DISPONIBLE: 0,
      EN_RESERVA: 0,
      OCUPADO: 0,
    };
    for (const puesto of puestos) resumen[puesto.estado] += 1;

    return {
      resumen,
      zonas: zonas.map(({ id_zona, nombre, es_destino, coord_x, coord_y }) => ({
        id_zona,
        nombre,
        es_destino,
        coord_x,
        coord_y,
      })),
      puestos: puestos.map((puesto) => ({
        id_puesto: puesto.id_puesto,
        codigo: puesto.codigo,
        zona: puesto.zona.nombre,
        coord_x: puesto.coord_x,
        coord_y: puesto.coord_y,
        radio_validacion_m: puesto.radio_validacion_m,
        estado: puesto.estado,
      })),
    };
  }
}
