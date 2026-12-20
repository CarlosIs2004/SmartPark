import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ConfirmarOcupacionDto {
  /** Spot marked on the map; the assigned one when missing (RF-18). */
  @IsOptional() @IsString() @MaxLength(10) codigo_puesto?: string;
}

/** Metres from the top left corner of the plan, like GET /mapa. */
export class UbicacionDto extends ConfirmarOcupacionDto {
  @IsNumber() @Min(-9999) @Max(9999) x!: number;
  @IsNumber() @Min(-9999) @Max(9999) y!: number;
  @IsNumber() @IsPositive() @Max(9999) precision_m!: number;
}

export class ConfirmarManualDto {
  @IsString() @IsNotEmpty() @MaxLength(10) codigo_puesto!: string;
}
