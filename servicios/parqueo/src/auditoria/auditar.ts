import { EntityManager } from 'typeorm';
import {
  OrigenAuditoria,
  RegistroAuditoria,
} from './registro-auditoria.entity';

interface Registro {
  accion: string;
  origen: OrigenAuditoria;
  id_usuario?: string;
  detalle?: string;
}

/** Writes in the caller's transaction: the change and its trace commit together. */
export async function auditar(
  manager: EntityManager,
  registro: Registro & { entidad_afectada: string; id_afectado: string },
): Promise<void> {
  await manager.insert(RegistroAuditoria, {
    ...registro,
    id_usuario: registro.id_usuario ?? null,
    detalle: registro.detalle ?? null,
  });
}

export function auditarEstancia(
  manager: EntityManager,
  { id_estancia, ...registro }: Registro & { id_estancia: string },
): Promise<void> {
  return auditar(manager, {
    ...registro,
    entidad_afectada: 'ESTANCIA',
    id_afectado: id_estancia,
  });
}
