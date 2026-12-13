import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('vehiculo')
export class Vehiculo {
  @PrimaryGeneratedColumn('uuid') id_vehiculo!: string;
  @Column({ type: 'uuid', nullable: true }) id_persona!: string | null;
  @Column({ type: 'varchar', length: 10, unique: true }) placa!: string;
  @Column({ type: 'boolean', default: false }) es_provisional!: boolean;
  @Column({ type: 'varchar', length: 150, nullable: true })
  descripcion!: string | null;
  @Column({ type: 'timestamptz', default: () => 'now()' })
  fecha_registro!: Date;
}
