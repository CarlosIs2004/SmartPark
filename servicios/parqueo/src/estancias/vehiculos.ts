import { EntityManager } from 'typeorm';

/**
 * Finds or registers the vehicle of a plate. It also locks its row, so two
 * operations on the same plate run one after another.
 */
export async function registrarVehiculo(
  manager: EntityManager,
  placa: string,
): Promise<string> {
  const [{ id_vehiculo }] = await manager.query(
    `INSERT INTO vehiculo (placa) VALUES ($1)
     ON CONFLICT (placa) DO UPDATE SET placa = EXCLUDED.placa
     RETURNING id_vehiculo`,
    [placa],
  );
  return id_vehiculo;
}
