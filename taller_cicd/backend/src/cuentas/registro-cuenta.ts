import { EntityManager } from 'typeorm';

export type AccionCuenta =
  | 'CUENTA_CREADA' | 'CUENTA_ACTIVADA' | 'CUENTA_HABILITADA' | 'CUENTA_DESHABILITADA';

/** RNF-09: in the same transaction as the change, so neither exists without the other. */
export const registrarAccion = (
  manager: EntityManager, accion: AccionCuenta, id_autor: string, id_usuario: string,
) => manager.query(
  'INSERT INTO registro_cuenta (accion, id_autor, id_usuario) VALUES ($1, $2, $3)',
  [accion, id_autor, id_usuario],
);
