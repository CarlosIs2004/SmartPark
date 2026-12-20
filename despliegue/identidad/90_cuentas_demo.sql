-- Fictitious demo accounts (RE-07). Loaded only by the demo stack and CI;
-- never apply to a database with real users.
-- encargado01 / smartpark1 -> ADMINISTRADOR (the attendant until Identidad renames roles)
-- mensual01   / smartpark1 -> LECTOR (monthly driver), e-mail already verified
-- Fixed ids: the optional Parqueo seed (servicios/parqueo/semilla) links to them.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

WITH datos(id_persona, id_usuario, nombres, apellidos, identificacion, correo, username, rol) AS (
  VALUES
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'b0000000-0000-4000-8000-000000000001'::uuid,
     'Eva', 'Mora', 'DEMO-0001', 'encargado01@smartpark.test', 'encargado01', 'ADMINISTRADOR'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'b0000000-0000-4000-8000-000000000002'::uuid,
     'Ana', 'Paz', 'DEMO-0002', 'mensual01@smartpark.test', 'mensual01', 'LECTOR')
),
personas AS (
  INSERT INTO persona (id_persona, nombres, apellidos, identificacion, correo)
  SELECT id_persona, nombres, apellidos, identificacion, correo FROM datos
  ON CONFLICT (identificacion) DO NOTHING
  RETURNING id_persona, identificacion
),
usuarios AS (
  INSERT INTO usuario (id_usuario, id_persona, username, password_hash, correo_verificado)
  SELECT d.id_usuario, p.id_persona, d.username, crypt('smartpark1', gen_salt('bf', 12)), TRUE
  FROM personas p JOIN datos d USING (identificacion)
  RETURNING id_usuario, username
)
INSERT INTO usuario_rol (id_usuario, id_rol)
SELECT u.id_usuario, r.id_rol
FROM usuarios u JOIN datos d USING (username) JOIN rol r ON r.nombre = d.rol;
