import { Matches } from 'class-validator';

export class VerificarDto {
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
  @Matches(/^\d{6}$/) codigo!: string;
}
