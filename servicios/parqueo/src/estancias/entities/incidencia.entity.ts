import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Puesto } from '../../mapa/entities/puesto.entity';
import { Estancia } from './estancia.entity';

export const TIPOS_NOVEDAD = [
  'PUESTO_OCUPADO',
  'PUESTO_DANADO',
  'PUESTO_MAL_ASIGNADO',
  'UBICACION_NO_VALIDADA',
  'OTRO',
] as const;
export type TipoNovedad = (typeof TIPOS_NOVEDAD)[number];
export type TipoAlerta = 'OCUPACION_NO_CONFIRMADA' | 'PUESTO_NO_DISPONIBLE';
export type EstadoIncidencia = 'PENDIENTE' | 'EN_REVISION' | 'RESUELTA';

/** Something the attendant has to check at the spot. */
@Entity('incidencia')
export class Incidencia {
  @PrimaryGeneratedColumn('uuid') id_incidencia!: string;
  @Column({ type: 'uuid' }) id_estancia!: string;
  @ManyToOne(() => Estancia)
  @JoinColumn({ name: 'id_estancia' })
  estancia!: Estancia;
  @Column({ type: 'uuid' }) id_puesto!: string;
  @ManyToOne(() => Puesto)
  @JoinColumn({ name: 'id_puesto' })
  puesto!: Puesto;
  @Column({ type: 'varchar', length: 20 }) origen!: 'SISTEMA' | 'CONDUCTOR';
  @Column({ type: 'varchar', length: 40 }) tipo!: TipoNovedad | TipoAlerta;
  @Column({ type: 'text', nullable: true }) observacion!: string | null;
  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado!: EstadoIncidencia;
  @Column({ type: 'varchar', length: 300, nullable: true })
  solucion!: string | null;
  @Column({ type: 'timestamptz', default: () => 'now()' }) fecha_reporte!: Date;
  @Column({ type: 'timestamptz', nullable: true })
  fecha_resolucion!: Date | null;
}
