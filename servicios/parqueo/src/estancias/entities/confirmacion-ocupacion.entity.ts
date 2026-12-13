import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('confirmacion_ocupacion')
export class ConfirmacionOcupacion {
  @PrimaryGeneratedColumn('uuid') id_confirmacion!: string;
  @Column({ type: 'uuid' }) id_estancia!: string;
  @Column({ type: 'uuid' }) id_puesto!: string;
  @Column({ type: 'varchar', length: 20 }) metodo!: 'UBICACION' | 'MANUAL';
  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true })
  precision_m!: number | null;
  @Column({ type: 'boolean', nullable: true }) dentro_radio!: boolean | null;
  @Column({ type: 'timestamptz', default: () => 'now()' }) fecha_hora!: Date;
}
