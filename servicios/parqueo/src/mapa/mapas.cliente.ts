import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** GET /plano of Mapas: no spot states, no driver data. */
export interface PlanoDeMapas {
  zonas: {
    id_zona: string;
    nombre: string;
    es_destino: boolean;
    coord_x: number;
    coord_y: number;
  }[];
  puestos: { codigo: string; zona: string; coord_x: number; coord_y: number }[];
  /** For each destination (Mapas' id_zona), spot codes from nearest to farthest. */
  cercania: Record<string, string[]>;
}

/**
 * Talks to the Mapas microservice (servicios/mapas), owner of the plan and of
 * the nearest order. Mapas and Parqueo generate their ids separately, so they
 * match zones by name and spots by code. Without MAPAS_URL, Parqueo uses its
 * own copy of the plan: that is how its isolated tests run.
 */
@Injectable()
export class MapasCliente {
  constructor(private readonly config: ConfigService) {}

  get activo(): boolean {
    return !!this.config.get<string>('MAPAS_URL');
  }

  async plano(): Promise<PlanoDeMapas> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`${this.config.get<string>('MAPAS_URL')}/plano`, {
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      throw new ServiceUnavailableException('Mapas no disponible');
    }
    if (!respuesta.ok) {
      throw new ServiceUnavailableException('Mapas no disponible');
    }
    return (await respuesta.json()) as PlanoDeMapas;
  }

  /** Spot codes from nearest to farthest; empty when the zone is no destination. */
  async cercania(nombreZona: string): Promise<string[]> {
    const plano = await this.plano();
    const zona = plano.zonas.find((z) => z.nombre === nombreZona);
    return (zona?.es_destino && plano.cercania[zona.id_zona]) || [];
  }
}
