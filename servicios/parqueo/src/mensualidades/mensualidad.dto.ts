import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MetodoPagoDto } from '../estancias/dto/metodo-pago.dto';

export class MensualidadDto extends MetodoPagoDto {
  /** Account of the monthly driver in Identidad. */
  @IsString() @IsNotEmpty() @MaxLength(50) username!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) placa!: string;
}
