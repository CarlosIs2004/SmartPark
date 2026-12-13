import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type OrigenAuditoria =
  'ENCARGADO' | 'CONDUCTOR' | 'SISTEMA' | 'SIMULADO';

@Entity('registro_auditoria')
export class RegistroAuditoria {
  @PrimaryGeneratedColumn('uuid') id_registro!: string;
  @Column({ type: 'uuid', nullable: true }) id_usuario!: string | null;
  @Column({ type: 'varchar', length: 50 }) accion!: string;
  @Column({ type: 'varchar', length: 50 }) entidad_afectada!: string;
  @Column({ type: 'uuid', nullable: true }) id_afectado!: string | null;
  @Column({ type: 'text', nullable: true }) detalle!: string | null;
  @Column({ type: 'varchar', length: 20 }) origen!: OrigenAuditoria;
  @Column({ type: 'timestamptz', default: () => 'now()' }) fecha_hora!: Date;
}
