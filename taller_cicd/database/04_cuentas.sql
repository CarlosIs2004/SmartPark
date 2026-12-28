-- Incremental migration (RF-24, RNF-09): who created, activated, enabled or disabled each account.
-- New databases of docker compose load it on their own. On an existing one, from the repository root:
--   docker compose exec -T db-identidad psql -U identidad -d identidad_db -v ON_ERROR_STOP=1 < taller_cicd/database/04_cuentas.sql
CREATE TABLE IF NOT EXISTS registro_cuenta (
  id_registro BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accion VARCHAR(30) NOT NULL CHECK (accion IN
    ('CUENTA_CREADA', 'CUENTA_ACTIVADA', 'CUENTA_HABILITADA', 'CUENTA_DESHABILITADA')),
  id_autor UUID NOT NULL REFERENCES usuario(id_usuario),
  id_usuario UUID NOT NULL REFERENCES usuario(id_usuario)
);
