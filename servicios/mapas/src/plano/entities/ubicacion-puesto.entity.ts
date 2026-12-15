import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { decimalANumero } from './decimal.transformer';
import { Zona } from './zona.entity';

@Entity('ubicacion_puesto')
export class UbicacionPuesto {
  @PrimaryColumn({ type: 'varchar', length: 10 }) codigo!: string;
  @Column({ type: 'uuid' }) id_zona!: string;
  @ManyToOne(() => Zona)
  @JoinColumn({ name: 'id_zona' })
  zona!: Zona;
  @Column({
    type: 'decimal',
    precision: 9,
    scale: 2,
    transformer: decimalANumero,
  })
  coord_x!: number;
  @Column({
    type: 'decimal',
    precision: 9,
    scale: 2,
    transformer: decimalANumero,
  })
  coord_y!: number;
}
