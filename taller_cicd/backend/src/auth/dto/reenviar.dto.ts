import { Matches } from 'class-validator';

export class ReenviarDto {
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
}
