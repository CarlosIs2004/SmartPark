import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { decimalANumero } from '../../mapa/entities/decimal.transformer';

/** Rates and time limits. The row without an end date is the one in force. */
@Entity('tarifa')
export class Tarifa {
  @PrimaryGeneratedColumn('uuid') id_tarifa!: string;
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalANumero,
  })
  valor_fraccion!: number;
  @Column({ type: 'integer' }) minutos_fraccion!: number;
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalANumero,
  })
  valor_mensualidad!: number;
  @Column({ type: 'integer' }) minutos_reserva!: number;
  @Column({ type: 'integer' }) minutos_gracia!: number;
  @Column({ type: 'timestamptz', default: () => 'now()' }) vigente_desde!: Date;
  @Column({ type: 'timestamptz', nullable: true }) vigente_hasta!: Date | null;
}
