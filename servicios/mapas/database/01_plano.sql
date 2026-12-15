-- Parking plan: zones, spot locations and the nearest order per destination.
-- Coordinates in metres from the top left corner of the plan. Spots are known by
-- their code, which Parqueo also uses: ids are generated separately in each base.
BEGIN;

CREATE TABLE zona (
  id_zona UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(50) NOT NULL UNIQUE,
  es_destino BOOLEAN NOT NULL,
  coord_x DECIMAL(9,2) NOT NULL,
  coord_y DECIMAL(9,2) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA', 'INACTIVA'))
);

CREATE TABLE ubicacion_puesto (
  codigo VARCHAR(10) PRIMARY KEY,
  id_zona UUID NOT NULL REFERENCES zona(id_zona),
  coord_x DECIMAL(9,2) NOT NULL,
  coord_y DECIMAL(9,2) NOT NULL
);

CREATE TABLE cercania (
  id_zona UUID NOT NULL REFERENCES zona(id_zona),
  codigo_puesto VARCHAR(10) NOT NULL REFERENCES ubicacion_puesto(codigo),
  orden INTEGER NOT NULL CHECK (orden > 0), -- 1 = nearest
  PRIMARY KEY (id_zona, codigo_puesto),
  UNIQUE (id_zona, orden)
);

COMMIT;
