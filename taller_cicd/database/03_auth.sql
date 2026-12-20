-- Incremental migration (Laboratorio 04 - email verification and roles)
-- Apply with: docker exec -i biblioteca-postgres psql -U biblioteca -d biblioteca_db -v ON_ERROR_STOP=1 < taller_cicd/database/03_auth.sql
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo_verificado BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS verificacion_usuario (
  id_verificacion UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL REFERENCES usuario(id_usuario),
  codigo_hash VARCHAR(64) NOT NULL,
  vence_en TIMESTAMPTZ NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  usado BOOLEAN NOT NULL DEFAULT FALSE,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_verificacion_usuario ON verificacion_usuario(id_usuario, fecha_creacion DESC);

INSERT INTO rol(nombre, descripcion, estado)
VALUES ('LECTOR', 'Acceso de lectura', TRUE), ('ADMINISTRADOR', 'Gestión de usuarios', TRUE)
ON CONFLICT (nombre) DO NOTHING;
