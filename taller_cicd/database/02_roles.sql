-- Incremental: initial roles (Laboratorio 04 - roles)
-- Apply with: docker compose exec -T postgres psql -U biblioteca -d biblioteca_db < taller_cicd/database/02_roles.sql

BEGIN;

INSERT INTO rol (nombre, descripcion)
VALUES
  ('ADMINISTRADOR', 'Acceso total al sistema'),
  ('LECTOR', 'Acceso de solo lectura')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;
