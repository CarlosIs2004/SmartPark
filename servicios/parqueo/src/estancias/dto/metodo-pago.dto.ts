import {
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { METODOS_PAGO } from '../entities/pago.entity';
import type { MetodoPago } from '../entities/pago.entity';

/** How the money was received. Card and transfer need their reference (RF-10). */
export class MetodoPagoDto {
  @IsIn(METODOS_PAGO) metodo!: MetodoPago;
  @ValidateIf(
    (dto: MetodoPagoDto) => dto.metodo !== 'EFECTIVO' || !!dto.referencia,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  referencia?: string;
}
