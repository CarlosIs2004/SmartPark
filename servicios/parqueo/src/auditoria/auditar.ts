import { EntityManager } from 'typeorm';
import {
  OrigenAuditoria,
  RegistroAuditoria,
} from './registro-auditoria.entity';

/** Writes in the caller's transaction: the change and its trace commit together. */
export async function auditarEstancia(
  manager: EntityManager,
  registro: {
    accion: string;
    id_estancia: string;
    origen: OrigenAuditoria;
    id_usuario?: string;
    detalle?: string;
  },
): Promise<void> {
  await manager.insert(RegistroAuditoria, {
    accion: registro.accion,
    entidad_afectada: 'ESTANCIA',
    id_afectado: registro.id_estancia,
    origen: registro.origen,
    id_usuario: registro.id_usuario ?? null,
    detalle: registro.detalle ?? null,
  });
}
