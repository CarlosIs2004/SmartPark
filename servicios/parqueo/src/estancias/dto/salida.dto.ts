import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { METODOS_PAGO } from '../entities/pago.entity';
import type { MetodoPago } from '../entities/pago.entity';

export class PagoDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99_999_999) monto!: number;
  @IsIn(METODOS_PAGO) metodo!: MetodoPago;
  @IsOptional() @IsString() @MaxLength(50) referencia?: string;
}

export class SalidaManualDto {
  @IsString() @IsNotEmpty() @MaxLength(200) motivo!: string;
  // The three checks RF-11 asks for when the vehicle has no plate.
  @IsOptional() @IsBoolean() qr_verificado?: boolean;
  @IsOptional() @IsBoolean() imagen_verificada?: boolean;
  @IsOptional() @IsBoolean() descripcion_verificada?: boolean;
}
