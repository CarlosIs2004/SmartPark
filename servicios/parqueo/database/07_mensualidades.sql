-- Monthly passes, linked to the plate of the vehicle.
BEGIN;

CREATE TABLE mensualidad (
  id_mensualidad UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_vehiculo UUID NOT NULL REFERENCES vehiculo(id_vehiculo),
  id_usuario UUID NOT NULL, -- driver account in the Identidad service
  username VARCHAR(50) NOT NULL,
  -- Instants, not dates: RN-11 charges only the time after the pass ends.
  fecha_inicio TIMESTAMPTZ NOT NULL,
  fecha_fin TIMESTAMPTZ NOT NULL,
  valor DECIMAL(10,2) NOT NULL CHECK (valor >= 0),
  metodo_pago VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')),
  referencia VARCHAR(50),
  CHECK (fecha_fin > fecha_inicio)
);
CREATE INDEX ix_mensualidad_vehiculo ON mensualidad (id_vehiculo, fecha_fin);

-- The vehicle came in with a pass in force (RF-22).
ALTER TABLE estancia ADD COLUMN es_mensual BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
