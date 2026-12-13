import { Column, Entity, PrimaryColumn } from 'typeorm';
import { decimalANumero } from '../../mapa/entities/decimal.transformer';

const METROS = {
  type: 'decimal',
  precision: 9,
  scale: 2,
  transformer: decimalANumero,
} as const;

/** Overwritten by each reading: the driver's route is never stored (RNF-10). */
@Entity('ubicacion_temporal')
export class UbicacionTemporal {
  @PrimaryColumn({ type: 'uuid' }) id_estancia!: string;
  @Column(METROS) referencia_x!: number;
  @Column(METROS) referencia_y!: number;
  @Column({ type: 'timestamptz' }) estable_desde!: Date;
  @Column(METROS) ultima_x!: number;
  @Column(METROS) ultima_y!: number;
  @Column(METROS) precision_m!: number;
  @Column({ type: 'timestamptz' }) ultima_lectura!: Date;
}
