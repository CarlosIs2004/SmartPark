import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type EstadoSesion = 'EMITIDA' | 'ABIERTA' | 'REVOCADA';

@Entity('sesion_qr')
export class SesionQr {
  @PrimaryGeneratedColumn('uuid') id_sesion!: string;
  @Column({ type: 'uuid', unique: true }) id_estancia!: string;
  @Column({ type: 'char', length: 64, unique: true }) token_hash!: string;
  @Column({ type: 'timestamptz', default: () => 'now()' })
  fecha_creacion!: Date;
  @Column({ type: 'timestamptz', nullable: true })
  fecha_revocacion!: Date | null;
  @Column({ type: 'varchar', length: 20, default: 'EMITIDA' })
  estado!: EstadoSesion;
}
