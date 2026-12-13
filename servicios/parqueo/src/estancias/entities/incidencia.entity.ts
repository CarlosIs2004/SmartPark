import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Puesto } from '../../mapa/entities/puesto.entity';
import { Estancia } from './estancia.entity';

export type TipoIncidencia = 'OCUPACION_NO_CONFIRMADA' | 'PUESTO_NO_DISPONIBLE';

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
  @Column({ type: 'varchar', length: 40 }) tipo!: TipoIncidencia;
  @Column({ type: 'text', nullable: true }) observacion!: string | null;
  @Column({ type: 'varchar', length: 20, default: 'PENDIENTE' })
  estado!: 'PENDIENTE' | 'RESUELTA';
  @Column({ type: 'timestamptz', default: () => 'now()' }) fecha_reporte!: Date;
  @Column({ type: 'timestamptz', nullable: true })
  fecha_resolucion!: Date | null;
}
