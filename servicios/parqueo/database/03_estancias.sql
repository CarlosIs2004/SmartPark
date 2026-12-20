-- Vehicles, stays, QR sessions and audit trail.
BEGIN;

CREATE SEQUENCE estancia_codigo_seq;
CREATE SEQUENCE vehiculo_provisional_seq;

CREATE TABLE vehiculo (
  id_vehiculo UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_persona UUID, -- person id in the Identidad service; no foreign key across databases
  placa VARCHAR(10) NOT NULL UNIQUE,
  es_provisional BOOLEAN NOT NULL DEFAULT FALSE,
  descripcion VARCHAR(150),
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE estancia (
  id_estancia UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo VARCHAR(10) NOT NULL UNIQUE
    DEFAULT 'E-' || to_char(nextval('estancia_codigo_seq'), 'FM9999000'),
  id_vehiculo UUID REFERENCES vehiculo(id_vehiculo),
  placa_leida VARCHAR(20) NOT NULL,
  id_zona_destino UUID REFERENCES zona(id_zona),
  id_puesto_asignado UUID REFERENCES puesto(id_puesto),
  id_puesto_ocupado UUID REFERENCES puesto(id_puesto),
  fecha_hora_solicitud TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_limite_confirmacion TIMESTAMPTZ,
  fecha_hora_ingreso TIMESTAMPTZ,
  fecha_hora_salida TIMESTAMPTZ,
  -- EN_ESPERA: the attendant has to confirm the plate (RF-02).
  estado VARCHAR(20) NOT NULL
    CHECK (estado IN ('EN_ESPERA', 'SOLICITADA', 'ACTIVA', 'PAGADA', 'CERRADA', 'CANCELADA')),
  motivo_cierre VARCHAR(30),
  CONSTRAINT estancia_vehiculo_check
    CHECK (id_vehiculo IS NOT NULL OR estado IN ('EN_ESPERA', 'CANCELADA'))
);

-- One open stay per vehicle, and one open stay per spot (OBJ-03).
CREATE UNIQUE INDEX uq_estancia_abierta_vehiculo ON estancia (id_vehiculo)
  WHERE estado IN ('EN_ESPERA', 'SOLICITADA', 'ACTIVA', 'PAGADA');
CREATE UNIQUE INDEX uq_estancia_abierta_puesto
  ON estancia ((COALESCE(id_puesto_ocupado, id_puesto_asignado)))
  WHERE estado IN ('SOLICITADA', 'ACTIVA', 'PAGADA');

CREATE TABLE sesion_qr (
  id_sesion UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_estancia UUID NOT NULL UNIQUE REFERENCES estancia(id_estancia),
  token_hash CHAR(64) NOT NULL UNIQUE, -- SHA-256; the token itself is never stored
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  fecha_revocacion TIMESTAMPTZ,
  estado VARCHAR(20) NOT NULL DEFAULT 'EMITIDA'
    CHECK (estado IN ('EMITIDA', 'ABIERTA', 'REVOCADA'))
);

CREATE TABLE registro_auditoria (
  id_registro UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID, -- user id in the Identidad service
  accion VARCHAR(50) NOT NULL,
  entidad_afectada VARCHAR(50) NOT NULL,
  id_afectado UUID,
  detalle TEXT,
  origen VARCHAR(20) NOT NULL CHECK (origen IN ('ENCARGADO', 'CONDUCTOR', 'SISTEMA', 'SIMULADO')),
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
