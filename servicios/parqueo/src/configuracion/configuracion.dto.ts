import { IsInt, IsNumber, Max, Min, ValidateIf } from 'class-validator';

// Unlike IsOptional, it rejects null: a setting can be left out, not emptied.
const SiSeEnvia = () => ValidateIf((_, valor) => valor !== undefined);

export class ConfiguracionDto {
  @SiSeEnvia()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999)
  valor_fraccion?: number;

  @SiSeEnvia() @IsInt() @Min(1) @Max(1440) minutos_fraccion?: number;

  @SiSeEnvia()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999)
  valor_mensualidad?: number;

  @SiSeEnvia() @IsInt() @Min(1) @Max(1440) minutos_reserva?: number;
  @SiSeEnvia() @IsInt() @Min(0) @Max(1440) minutos_gracia?: number;
  @SiSeEnvia() @IsInt() @Min(1) @Max(1000) radio_validacion_m?: number;
}
