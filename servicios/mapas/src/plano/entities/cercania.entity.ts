import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('cercania')
export class Cercania {
  @PrimaryColumn({ type: 'uuid' }) id_zona!: string;
  @PrimaryColumn({ type: 'varchar', length: 10 }) codigo_puesto!: string;
  @Column({ type: 'integer' }) orden!: number;
}
