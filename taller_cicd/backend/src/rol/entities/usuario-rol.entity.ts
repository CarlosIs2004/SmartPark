import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Unique,
} from 'typeorm';

@Entity('usuario_rol')
@Unique('uq_usuario_rol', ['id_usuario', 'id_rol'])
export class UsuarioRol {
  @PrimaryGeneratedColumn('uuid', { name: 'id_usuario_rol' })
  id_usuario_rol!: string;

  @Column({ name: 'id_usuario', type: 'uuid' })
  id_usuario!: string;

  @Column({ name: 'id_rol', type: 'uuid' })
  id_rol!: string;

  @Column({
    name: 'fecha_asignacion',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  fecha_asignacion!: Date;

  @Column({ type: 'boolean', default: true })
  estado!: boolean;
}
