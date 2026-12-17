import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { MetodoPago } from '../estancias/entities/pago.entity';
import { Vehiculo } from '../estancias/entities/vehiculo.entity';
import { decimalANumero } from '../mapa/entities/decimal.transformer';

/** Monthly pass of a plate. In force from fecha_inicio until fecha_fin. */
@Entity('mensualidad')
export class Mensualidad {
  @PrimaryGeneratedColumn('uuid') id_mensualidad!: string;
  @Column({ type: 'uuid' }) id_vehiculo!: string;
  @ManyToOne(() => Vehiculo)
  @JoinColumn({ name: 'id_vehiculo' })
  vehiculo!: Vehiculo;
  @Column({ type: 'uuid' }) id_usuario!: string;
  @Column({ type: 'varchar', length: 50 }) username!: string;
  @Column({ type: 'timestamptz' }) fecha_inicio!: Date;
  @Column({ type: 'timestamptz' }) fecha_fin!: Date;
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalANumero,
  })
  valor!: number;
  @Column({ type: 'varchar', length: 20 }) metodo_pago!: MetodoPago;
  @Column({ type: 'varchar', length: 50, nullable: true })
  referencia!: string | null;
}
