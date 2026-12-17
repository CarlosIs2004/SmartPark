import { IsString, Matches } from 'class-validator';

export class LoginDto {
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
  @IsString() password!: string;
}
