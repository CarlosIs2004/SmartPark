import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { TIPOS_NOVEDAD } from '../entities/incidencia.entity';
import type { TipoNovedad } from '../entities/incidencia.entity';

export class NovedadDto {
  @IsIn(TIPOS_NOVEDAD) tipo!: TipoNovedad;
  @IsString() @IsNotEmpty() @MaxLength(300) observacion!: string;
  /**
   * Spot the driver sees on the screen. A repeated tap on «puesto ocupado» is
   * rejected instead of being applied to the new spot.
   */
  @IsOptional() @IsString() @MaxLength(10) codigo_puesto?: string;
}

export class ResolucionDto {
  @IsString() @IsNotEmpty() @MaxLength(300) solucion!: string;
}
