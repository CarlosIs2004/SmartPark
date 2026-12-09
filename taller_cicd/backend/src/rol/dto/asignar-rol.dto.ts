import { IsUUID } from 'class-validator';

export class AsignarRolDto {
  @IsUUID()
  id_usuario: string;

  @IsUUID()
  id_rol: string;
}
