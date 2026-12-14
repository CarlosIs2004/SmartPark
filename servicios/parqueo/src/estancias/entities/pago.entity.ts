import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { decimalANumero } from '../../mapa/entities/decimal.transformer';

export const METODOS_PAGO = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number];

/** The money is collected outside the system; this is the attendant's record. */
@Entity('pago')
export class Pago {
  @PrimaryGeneratedColumn('uuid') id_pago!: string;
  @Column({ type: 'uuid' }) id_estancia!: string;
  @Column({ type: 'uuid' }) id_tarifa!: string;
  @Column({ type: 'integer' }) minutos_cobrados!: number;
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalANumero,
  })
  monto!: number;
  @Column({ type: 'varchar', length: 20 }) metodo!: MetodoPago;
  @Column({ type: 'varchar', length: 50, nullable: true })
  referencia!: string | null;
  @Column({ type: 'timestamptz', default: () => 'now()' }) fecha_hora!: Date;
}
