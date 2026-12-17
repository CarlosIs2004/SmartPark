import { EntityManager } from 'typeorm';

// Arbitrary key shared by every transaction that takes a free spot.
const CANDADO_ASIGNACION = 7_201;

/** Until commit, nobody else can take a spot this transaction read as free. */
export async function bloquearAsignaciones(
  manager: EntityManager,
): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock($1)', [CANDADO_ASIGNACION]);
}
