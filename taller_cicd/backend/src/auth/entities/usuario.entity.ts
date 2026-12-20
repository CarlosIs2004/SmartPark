import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('usuario')
export class Usuario {
  @PrimaryGeneratedColumn('uuid') id_usuario!: string;
  @Column({ type: 'uuid', unique: true }) id_persona!: string;
  @Column({ type: 'varchar', length: 50, unique: true }) username!: string;
  @Column({ type: 'varchar', length: 255 }) password_hash!: string;
  @Column({ type: 'boolean', default: true }) estado!: boolean;
  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' }) fecha_creacion!: Date;
  @Column({ type: 'boolean', default: false }) correo_verificado!: boolean;
}
