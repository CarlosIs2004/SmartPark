import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('verificacion_usuario')
export class VerificacionUsuario {
  @PrimaryGeneratedColumn('uuid') id_verificacion!: string;
  @Column({ type: 'uuid' }) id_usuario!: string;
  @Column({ type: 'varchar', length: 64 }) codigo_hash!: string;
  @Column({ type: 'timestamptz' }) vence_en!: Date;
  @Column({ type: 'integer', default: 0 }) intentos!: number;
  @Column({ type: 'boolean', default: false }) usado!: boolean;
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' }) fecha_creacion!: Date;
}
