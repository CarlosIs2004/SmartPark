import { IsUUID } from 'class-validator';

export class ElegirDestinoDto {
  @IsUUID() id_zona!: string;
}

export class TalanqueraDto {
  @IsUUID() id_estancia!: string;
}
