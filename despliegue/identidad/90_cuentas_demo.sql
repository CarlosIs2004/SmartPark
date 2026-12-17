-- Fictitious demo accounts (RE-07). Loaded only by the demo stack and CI;
-- never apply to a database with real users.
-- encargado01 / smartpark1 -> ADMINISTRADOR (the attendant until Identidad renames roles)
-- mensual01   / smartpark1 -> LECTOR (monthly driver), e-mail already verified
CREATE EXTENSION IF NOT EXISTS pgcrypto;

WITH datos(nombres, apellidos, identificacion, correo, username, rol) AS (
  VALUES
    ('Eva', 'Mora', 'DEMO-0001', 'encargado01@smartpark.test', 'encargado01', 'ADMINISTRADOR'),
    ('Ana', 'Paz', 'DEMO-0002', 'mensual01@smartpark.test', 'mensual01', 'LECTOR')
),
personas AS (
  INSERT INTO persona (nombres, apellidos, identificacion, correo)
  SELECT nombres, apellidos, identificacion, correo FROM datos
  ON CONFLICT (identificacion) DO NOTHING
  RETURNING id_persona, identificacion
),
usuarios AS (
  INSERT INTO usuario (id_persona, username, password_hash, correo_verificado)
  SELECT p.id_persona, d.username, crypt('smartpark1', gen_salt('bf', 12)), TRUE
  FROM personas p JOIN datos d USING (identificacion)
  RETURNING id_usuario, username
)
INSERT INTO usuario_rol (id_usuario, id_rol)
SELECT u.id_usuario, r.id_rol
FROM usuarios u JOIN datos d USING (username) JOIN rol r ON r.nombre = d.rol;
