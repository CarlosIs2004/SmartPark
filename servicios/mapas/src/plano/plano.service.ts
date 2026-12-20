import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cercania } from './entities/cercania.entity';
import { UbicacionPuesto } from './entities/ubicacion-puesto.entity';
import { Zona } from './entities/zona.entity';

@Injectable()
export class PlanoService {
  constructor(
    @InjectRepository(Zona) private readonly zonas: Repository<Zona>,
    @InjectRepository(UbicacionPuesto)
    private readonly ubicaciones: Repository<UbicacionPuesto>,
    @InjectRepository(Cercania)
    private readonly cercanias: Repository<Cercania>,
  ) {}

  /**
   * Static plan: active zones, where each spot is, and for each active
   * destination the spot codes from nearest to farthest. No spot states.
   */
  async obtener() {
    const [zonas, puestos, cercanias] = await Promise.all([
      this.zonas.find({
        where: { estado: 'ACTIVA' },
        order: { nombre: 'ASC' },
      }),
      this.ubicaciones.find({
        relations: { zona: true },
        order: { codigo: 'ASC' },
      }),
      this.cercanias.find({ order: { id_zona: 'ASC', orden: 'ASC' } }),
    ]);

    const activas = new Set(zonas.map((zona) => zona.id_zona));
    const cercania: Record<string, string[]> = {};
    for (const fila of cercanias) {
      if (!activas.has(fila.id_zona)) continue;
      (cercania[fila.id_zona] ??= []).push(fila.codigo_puesto);
    }

    return {
      zonas: zonas.map(({ id_zona, nombre, es_destino, coord_x, coord_y }) => ({
        id_zona,
        nombre,
        es_destino,
        coord_x,
        coord_y,
      })),
      puestos: puestos.map(({ codigo, zona, coord_x, coord_y }) => ({
        codigo,
        zona: zona.nombre,
        coord_x,
        coord_y,
      })),
      cercania,
    };
  }
}
