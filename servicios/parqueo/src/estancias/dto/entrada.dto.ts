import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LecturaPlacaDto {
  // An empty or unreadable text is a valid reading: the camera failed (RF-02).
  @IsString() @MaxLength(20) placa!: string;
}

export class CorregirPlacaDto {
  @IsString() @IsNotEmpty() @MaxLength(20) placa!: string;
}

export class PlacaProvisionalDto {
  @IsString() @IsNotEmpty() @MaxLength(150) descripcion!: string;
}
