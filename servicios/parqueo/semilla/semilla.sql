-- Optional demo seed for Parqueo (parqueo_db). Never loaded by tests or CI.
-- Loaded by database/99_semilla.sh only when the container gets SEMILLA=1.
-- Links by fixed id to the demo accounts of despliegue/identidad/90_cuentas_demo.sql:
--   mensual01   -> PBA-1234, monthly pass in force, parked in A-02
--   encargado01 -> registered the pass and the payments
-- Also: an occasional driver parked in B-12 and three closed, paid stays.
-- Times are relative to now(), so the data always looks recent.
-- Idempotent: running it again changes nothing.
BEGIN;

INSERT INTO vehiculo (id_vehiculo, id_persona, placa, descripcion) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'PBA-1234', 'Chevrolet Sail gris'),
  ('c0000000-0000-4000-8000-000000000002', NULL, 'GYE-4567', 'Kia Rio rojo'),
  ('c0000000-0000-4000-8000-000000000003', NULL, 'PCC-7788', 'Toyota Yaris blanco'),
  ('c0000000-0000-4000-8000-000000000004', NULL, 'TBD-3030', 'Hyundai Accent azul'),
  ('c0000000-0000-4000-8000-000000000005', NULL, 'MBA-9012', 'Mazda 3 negro')
ON CONFLICT DO NOTHING;

INSERT INTO mensualidad
  (id_mensualidad, id_vehiculo, id_usuario, username, fecha_inicio, fecha_fin, valor, metodo_pago, referencia)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   'b0000000-0000-4000-8000-000000000002', 'mensual01',
   now() - interval '10 days', now() + interval '20 days', 40.00, 'EFECTIVO', NULL)
ON CONFLICT DO NOTHING;

-- Stays: two vehicles inside (ACTIVA, occupancy confirmed) and three closed ones.
INSERT INTO estancia
  (id_estancia, id_vehiculo, placa_leida, id_zona_destino, id_puesto_asignado, id_puesto_ocupado,
   fecha_hora_solicitud, fecha_limite_confirmacion, fecha_hora_ingreso, fecha_hora_salida,
   fecha_hora_corte, fecha_limite_salida, estado, motivo_cierre, ocupacion, es_mensual)
SELECT s.id::uuid, s.vehiculo::uuid, s.placa, z.id_zona, p.id_puesto, p.id_puesto,
       now() - s.entro - interval '2 minutes',
       now() - s.entro + interval '5 minutes',
       now() - s.entro,
       now() - s.salio,
       now() - s.salio - interval '5 minutes',
       now() - s.salio + interval '10 minutes',
       s.estado, s.motivo, 'CONFIRMADA', s.mensual
FROM (VALUES
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'PBA-1234', 'Bloque A', 'A-02',
   interval '3 hours', NULL::interval, 'ACTIVA', NULL, TRUE),
  ('e0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003', 'PCC-7788', 'Bloque B', 'B-12',
   interval '90 minutes', NULL, 'ACTIVA', NULL, FALSE),
  ('e0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004', 'TBD-3030', 'Bloque C', 'C-03',
   interval '1 day 4 hours', interval '1 day 1 hour 10 minutes', 'CERRADA', 'SALIDA_REGISTRADA', FALSE),
  ('e0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000005', 'MBA-9012', 'Bloque B', 'B-11',
   interval '2 days 2 hours', interval '2 days 40 minutes', 'CERRADA', 'SALIDA_REGISTRADA', FALSE),
  ('e0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000002', 'GYE-4567', 'Bloque A', 'A-01',
   interval '3 days 1 hour', interval '3 days 15 minutes', 'CERRADA', 'SALIDA_REGISTRADA', FALSE)
) AS s(id, vehiculo, placa, zona, puesto, entro, salio, estado, motivo, mensual)
JOIN zona z ON z.nombre = s.zona
JOIN puesto p ON p.codigo = s.puesto
ON CONFLICT DO NOTHING;

-- Open stays keep their spot taken.
UPDATE puesto SET estado = 'OCUPADO'
WHERE id_puesto IN (
  SELECT id_puesto_ocupado FROM estancia
  WHERE estado = 'ACTIVA'
    AND id_estancia IN ('e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002')
);

INSERT INTO confirmacion_ocupacion (id_confirmacion, id_estancia, id_puesto, metodo, precision_m, dentro_radio, fecha_hora)
SELECT ('f0000000-0000-4000-8000-00000000000' || right(e.id_estancia::text, 1))::uuid,
       e.id_estancia, e.id_puesto_ocupado, 'UBICACION', 4.5, TRUE, e.fecha_hora_ingreso + interval '3 minutes'
FROM estancia e
WHERE e.id_estancia::text LIKE 'e0000000-0000-4000-8000-00000000000_'
ON CONFLICT DO NOTHING;

-- Closed stays were paid by the hour fraction in force (1.00 per 60 minutes).
INSERT INTO pago (id_pago, id_estancia, id_tarifa, minutos_cobrados, monto, metodo, referencia, fecha_hora)
SELECT p.id::uuid, e.id_estancia, t.id_tarifa, p.minutos, p.monto, p.metodo, p.referencia, e.fecha_hora_corte
FROM (VALUES
  ('90000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000003', 165, 3.00, 'EFECTIVO', NULL),
  ('90000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000004', 75, 2.00, 'TARJETA', 'VOU-4471'),
  ('90000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000005', 40, 1.00, 'TRANSFERENCIA', 'TRF-000456')
) AS p(id, estancia, minutos, monto, metodo, referencia)
JOIN estancia e ON e.id_estancia = p.estancia::uuid
JOIN tarifa t ON t.vigente_hasta IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO registro_auditoria (id_registro, id_usuario, accion, entidad_afectada, id_afectado, detalle, origen, fecha_hora)
SELECT a.id::uuid, a.usuario::uuid, a.accion, a.entidad, a.afectado::uuid, a.detalle, a.origen, now() - a.hace
FROM (VALUES
  ('80000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'MENSUALIDAD_REGISTRADA', 'MENSUALIDAD',
   'd0000000-0000-4000-8000-000000000001', 'PBA-1234 · mensual01', 'ENCARGADO', interval '10 days'),
  ('80000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'PAGO_CONFIRMADO', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000005', 'USD 1.00, TRANSFERENCIA', 'ENCARGADO', interval '3 days 20 minutes'),
  ('80000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'PAGO_CONFIRMADO', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000004', 'USD 2.00, TARJETA', 'ENCARGADO', interval '2 days 45 minutes'),
  ('80000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'PAGO_CONFIRMADO', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000003', 'USD 3.00, EFECTIVO', 'ENCARGADO', interval '1 day 1 hour 15 minutes'),
  ('80000000-0000-4000-8000-000000000005', NULL, 'LECTURA_PLACA_ENTRADA', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000001', 'Lectura: PBA-1234', 'SIMULADO', interval '3 hours 2 minutes'),
  ('80000000-0000-4000-8000-000000000006', NULL, 'CONFIRMACION_OCUPACION', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000001', 'Puesto A-02, ubicación simulada', 'CONDUCTOR', interval '2 hours 57 minutes'),
  ('80000000-0000-4000-8000-000000000007', NULL, 'LECTURA_PLACA_ENTRADA', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000002', 'Lectura: PCC-7788', 'SIMULADO', interval '92 minutes'),
  ('80000000-0000-4000-8000-000000000008', NULL, 'CONFIRMACION_OCUPACION', 'ESTANCIA',
   'e0000000-0000-4000-8000-000000000002', 'Puesto B-12, ubicación simulada', 'CONDUCTOR', interval '87 minutes')
) AS a(id, usuario, accion, entidad, afectado, detalle, origen, hace)
ON CONFLICT DO NOTHING;

COMMIT;
