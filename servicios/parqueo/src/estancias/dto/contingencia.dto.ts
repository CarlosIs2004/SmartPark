import { IsISO8601, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** One line of the paper sheet (RN-10). */
export class ContingenciaDto {
  @IsString() @IsNotEmpty() @MaxLength(20) placa!: string;
  @IsString() @IsNotEmpty() @MaxLength(10) codigo_puesto!: string;
  @IsISO8601({ strict: true }) fecha_hora_ingreso!: string;
}
