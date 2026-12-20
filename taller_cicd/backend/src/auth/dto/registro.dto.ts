import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegistroDto {
  @IsString() @IsNotEmpty() @MaxLength(100) nombres!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) apellidos!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) identificacion!: string;
  @IsEmail() @MaxLength(150) correo!: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
  @IsString() @MinLength(10) @MaxLength(72) password!: string;
}
