import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { decimalANumero } from './decimal.transformer';
import { Zona } from './zona.entity';

export const ESTADOS_PUESTO = ['DISPONIBLE', 'EN_RESERVA', 'OCUPADO'] as const;
export type EstadoPuesto = (typeof ESTADOS_PUESTO)[number];

@Entity('puesto')
export class Puesto {
  @PrimaryGeneratedColumn('uuid') id_puesto!: string;
  @Column({ type: 'uuid' }) id_zona!: string;
  @ManyToOne(() => Zona)
  @JoinColumn({ name: 'id_zona' })
  zona!: Zona;
  @Column({ type: 'varchar', length: 10, unique: true }) codigo!: string;
  @Column({
    type: 'decimal',
    precision: 9,
    scale: 2,
    transformer: decimalANumero,
  })
  coord_x!: number;
  @Column({
    type: 'decimal',
    precision: 9,
    scale: 2,
    transformer: decimalANumero,
  })
  coord_y!: number;
  @Column({ type: 'integer', default: 10 }) radio_validacion_m!: number;
  @Column({ type: 'varchar', length: 25, default: 'DISPONIBLE' })
  estado!: EstadoPuesto;
}
