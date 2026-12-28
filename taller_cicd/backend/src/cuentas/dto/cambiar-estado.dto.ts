import { IsBoolean } from 'class-validator';

export class CambiarEstadoDto {
  @IsBoolean() habilitada!: boolean;
}
