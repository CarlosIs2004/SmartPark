import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { decimalANumero } from './decimal.transformer';

@Entity('zona')
export class Zona {
  @PrimaryGeneratedColumn('uuid') id_zona!: string;
  @Column({ type: 'varchar', length: 50, unique: true }) nombre!: string;
  @Column({ type: 'boolean' }) es_destino!: boolean;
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
  @Column({ type: 'varchar', length: 20, default: 'ACTIVA' }) estado!: string;
}
