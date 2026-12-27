import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// The plan hardly ever changes: once loaded, Mapas is asked at most this often.
const MS_ENTRE_CONSULTAS = Number(process.env.MAPAS_RENOVAR_MS ?? 30_000);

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
 *
 * The last good plan stays in memory and answers every request, so Parqueo
 * keeps assigning spots when Mapas is slow or down (Plan_Microservicios, rule 7).
 */
@Injectable()
export class MapasCliente implements OnModuleInit {
  private readonly logger = new Logger(MapasCliente.name);
  private copia: PlanoDeMapas | null = null;
  private ultimaConsulta = 0;
  private enCurso: Promise<PlanoDeMapas> | null = null;

  constructor(private readonly config: ConfigService) {}

  get activo(): boolean {
    return !!this.config.get<string>('MAPAS_URL');
  }

  /** Loads the copy in the background: Parqueo starts even without Mapas. */
  onModuleInit(): void {
    if (this.activo) this.renovar();
  }

  /** The copy, renewed in the background; waits for Mapas only without one. */
  async plano(): Promise<PlanoDeMapas> {
    if (!this.copia) return this.consultar();
    if (Date.now() - this.ultimaConsulta >= MS_ENTRE_CONSULTAS) this.renovar();
    return this.copia;
  }

  private renovar(): void {
    this.consultar().catch(() =>
      this.logger.warn(
        this.copia
          ? 'Mapas no disponible: se usa la última copia del plano'
          : 'Mapas no disponible: todavía no hay una copia del plano',
      ),
    );
  }

  /** One request at a time, shared by everyone who needs the plan meanwhile. */
  private consultar(): Promise<PlanoDeMapas> {
    this.enCurso ??= this.pedirPlano().finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  private async pedirPlano(): Promise<PlanoDeMapas> {
    this.ultimaConsulta = Date.now();
    try {
      const respuesta = await fetch(
        `${this.config.get<string>('MAPAS_URL')}/plano`,
        { signal: AbortSignal.timeout(3000) },
      );
      const plano = (await respuesta.json()) as PlanoDeMapas;
      if (!respuesta.ok || !plano.zonas || !plano.puestos || !plano.cercania) {
        throw new Error('Respuesta no válida');
      }
      this.copia = plano;
      return plano;
    } catch {
      throw new ServiceUnavailableException('Mapas no disponible');
    }
  }

  /** Spot codes from nearest to farthest; empty when the zone is no destination. */
  async cercania(nombreZona: string): Promise<string[]> {
    const plano = await this.plano();
    const zona = plano.zonas.find((z) => z.nombre === nombreZona);
    return (zona?.es_destino && plano.cercania[zona.id_zona]) || [];
  }
}
