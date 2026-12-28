import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Without a password: the holder defines it when activating the account. */
export class CrearCuentaDto {
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(100) nombres!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(100) apellidos!: string;
  @IsEmail() @MaxLength(150) correo!: string;
  @Matches(/^[a-zA-Z0-9._-]{4,30}$/) username!: string;
}

/** Data of a monthly driver (RF-13). */
export class CrearConductorDto extends CrearCuentaDto {
  @IsString() @Matches(/\S/) @MaxLength(20) identificacion!: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;
}
