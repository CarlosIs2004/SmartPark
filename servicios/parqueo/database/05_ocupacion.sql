-- Occupation of the spot: confirmation, last known location and incidents.
BEGIN;

ALTER TABLE estancia ADD COLUMN ocupacion VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
  CHECK (ocupacion IN ('PENDIENTE', 'CONFIRMADA', 'NO_CONFIRMADA'));

-- A stay without confirmation keeps its assigned spot only as information for
-- the attendant (RN-01); the spot itself is free again (RF-17).
DROP INDEX uq_estancia_abierta_puesto;
CREATE UNIQUE INDEX uq_estancia_abierta_puesto
  ON estancia ((COALESCE(id_puesto_ocupado, id_puesto_asignado)))
  WHERE estado IN ('SOLICITADA', 'ACTIVA', 'PAGADA') AND ocupacion <> 'NO_CONFIRMADA';

-- RNF-10: no position history. One row per stay, overwritten by each reading and
-- deleted when the occupation is settled.
CREATE TABLE ubicacion_temporal (
  id_estancia UUID PRIMARY KEY REFERENCES estancia(id_estancia),
  referencia_x DECIMAL(9,2) NOT NULL, -- point the driver has stayed around
  referencia_y DECIMAL(9,2) NOT NULL,
  estable_desde TIMESTAMPTZ NOT NULL,
  ultima_x DECIMAL(9,2) NOT NULL,
  ultima_y DECIMAL(9,2) NOT NULL,
  precision_m DECIMAL(6,2) NOT NULL,
  ultima_lectura TIMESTAMPTZ NOT NULL
);

CREATE TABLE confirmacion_ocupacion (
  id_confirmacion UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_estancia UUID NOT NULL REFERENCES estancia(id_estancia),
  id_puesto UUID NOT NULL REFERENCES puesto(id_puesto),
  metodo VARCHAR(20) NOT NULL CHECK (metodo IN ('UBICACION', 'MANUAL')),
  precision_m DECIMAL(6,2),
  dentro_radio BOOLEAN,
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE incidencia (
  id_incidencia UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_estancia UUID NOT NULL REFERENCES estancia(id_estancia),
  id_puesto UUID NOT NULL REFERENCES puesto(id_puesto),
  origen VARCHAR(20) NOT NULL CHECK (origen IN ('SISTEMA', 'CONDUCTOR')),
  tipo VARCHAR(40) NOT NULL,
  observacion TEXT,
  estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'RESUELTA')),
  fecha_reporte TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_resolucion TIMESTAMPTZ
);
-- Repeating the same failed attempt does not flood the attendant's panel.
CREATE UNIQUE INDEX uq_incidencia_pendiente
  ON incidencia (id_estancia, id_puesto, tipo) WHERE estado = 'PENDIENTE';

COMMIT;
