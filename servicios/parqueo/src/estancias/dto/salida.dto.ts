import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MetodoPagoDto } from './metodo-pago.dto';

export class PagoDto extends MetodoPagoDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99_999_999) monto!: number;
}

export class SalidaManualDto {
  @IsString() @IsNotEmpty() @MaxLength(200) motivo!: string;
  // The three checks RF-11 asks for when the vehicle has no plate.
  @IsOptional() @IsBoolean() qr_verificado?: boolean;
  @IsOptional() @IsBoolean() imagen_verificada?: boolean;
  @IsOptional() @IsBoolean() descripcion_verificada?: boolean;
}
