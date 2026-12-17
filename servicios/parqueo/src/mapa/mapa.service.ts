import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Cercania } from './entities/cercania.entity';
import { EstadoPuesto, Puesto } from './entities/puesto.entity';
import { Zona } from './entities/zona.entity';
import { MapasCliente } from './mapas.cliente';

@Injectable()
export class MapaService {
  constructor(
    @InjectRepository(Zona) private readonly zonas: Repository<Zona>,
    @InjectRepository(Puesto) private readonly puestos: Repository<Puesto>,
    @InjectRepository(Cercania)
    private readonly cercanias: Repository<Cercania>,
    private readonly mapas: MapasCliente,
  ) {}

  /**
   * Spot ids ordered from nearest to farthest from a destination, whatever their
   * state. Empty when the zone is not a destination.
   */
  async puestosPorCercania(id_zona: string): Promise<string[]> {
    if (this.mapas.activo) return this.cercaniaDeMapas(id_zona);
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
    if (this.mapas.activo) return this.obtenerConMapas();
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

  /** Mapas gives the order by spot code; Parqueo reserves by its own ids. */
  private async cercaniaDeMapas(id_zona: string): Promise<string[]> {
    const zona = await this.zonas.findOneBy({ id_zona, estado: 'ACTIVA' });
    if (!zona) return [];
    const codigos = await this.mapas.cercania(zona.nombre);
    const puestos = await this.puestos.find({
      select: { id_puesto: true, codigo: true },
    });
    const porCodigo = new Map(puestos.map((p) => [p.codigo, p.id_puesto]));
    return codigos.flatMap((codigo) => porCodigo.get(codigo) ?? []);
  }

  /**
   * Geometry from Mapas; ids, state and radius of each spot from Parqueo, so
   * the web keeps sending Parqueo's ids. Only what both services know is shown.
   */
  private async obtenerConMapas() {
    const [plano, zonas, puestos] = await Promise.all([
      this.mapas.plano(),
      this.zonas.find({ where: { estado: 'ACTIVA' } }),
      this.puestos.find(),
    ]);
    const zonaPorNombre = new Map(zonas.map((z) => [z.nombre, z]));
    const puestoPorCodigo = new Map(puestos.map((p) => [p.codigo, p]));
    const resumen: Record<EstadoPuesto, number> = {
      DISPONIBLE: 0,
      EN_RESERVA: 0,
      OCUPADO: 0,
    };
    for (const puesto of puestos) resumen[puesto.estado] += 1;

    return {
      resumen,
      zonas: plano.zonas.flatMap((z) => {
        const propia = zonaPorNombre.get(z.nombre);
        if (!propia) return [];
        return [
          {
            id_zona: propia.id_zona,
            nombre: z.nombre,
            es_destino: propia.es_destino,
            coord_x: z.coord_x,
            coord_y: z.coord_y,
          },
        ];
      }),
      puestos: plano.puestos.flatMap((p) => {
        const propio = puestoPorCodigo.get(p.codigo);
        if (!propio) return [];
        return [
          {
            id_puesto: propio.id_puesto,
            codigo: p.codigo,
            zona: p.zona,
            coord_x: p.coord_x,
            coord_y: p.coord_y,
            radio_validacion_m: propio.radio_validacion_m,
            estado: propio.estado,
          },
        ];
      }),
    };
  }
}
