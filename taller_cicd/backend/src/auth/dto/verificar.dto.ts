import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class VerificarDto {
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
  @Matches(/^\d{6}$/) codigo!: string;
  /** The holder defines it here: the attendant never knows it (RF-24). */
  @IsString() @MinLength(10) @MaxLength(72) password!: string;
}
