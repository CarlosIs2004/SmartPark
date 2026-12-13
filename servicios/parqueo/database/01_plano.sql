-- Parking plan: zones and spots. Coordinates in metres from the top left corner of the plan.
BEGIN;

CREATE TABLE zona (
  id_zona UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(50) NOT NULL UNIQUE,
  es_destino BOOLEAN NOT NULL,
  coord_x DECIMAL(9,2) NOT NULL,
  coord_y DECIMAL(9,2) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA', 'INACTIVA'))
);

CREATE TABLE puesto (
  id_puesto UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_zona UUID NOT NULL REFERENCES zona(id_zona),
  codigo VARCHAR(10) NOT NULL UNIQUE,
  coord_x DECIMAL(9,2) NOT NULL,
  coord_y DECIMAL(9,2) NOT NULL,
  radio_validacion_m INTEGER NOT NULL DEFAULT 10 CHECK (radio_validacion_m > 0),
  estado VARCHAR(25) NOT NULL DEFAULT 'DISPONIBLE'
    CHECK (estado IN ('DISPONIBLE', 'EN_RESERVA', 'OCUPADO'))
);

COMMIT;
