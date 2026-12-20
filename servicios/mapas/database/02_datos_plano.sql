-- Fictional plan taken from Documents/SmartPark_prototipo_navegable.html (4.4 px = 1 m).
-- Same values Parqueo seeded before the plan moved here.
BEGIN;

INSERT INTO zona (nombre, es_destino, coord_x, coord_y) VALUES
  ('Bloque A', TRUE, 65 / 4.4, 39 / 4.4),
  ('Bloque B', TRUE, 176 / 4.4, 39 / 4.4),
  ('Bloque C', TRUE, 286 / 4.4, 39 / 4.4),
  ('Vestíbulo', FALSE, 268 / 4.4, 418 / 4.4);

-- Six spots per row, 55 px apart; each point is the centre of the spot.
INSERT INTO ubicacion_puesto (id_zona, codigo, coord_x, coord_y)
SELECT z.id_zona,
       fila.letra || '-' || lpad((fila.primero + n)::text, 2, '0'),
       (14 + 55 * n + 24.5) / 4.4,
       (fila.y + 29) / 4.4
FROM (VALUES ('A', 1, 82), ('B', 10, 186), ('C', 1, 290)) AS fila(letra, primero, y)
JOIN zona z ON z.nombre = 'Bloque ' || fila.letra
CROSS JOIN generate_series(0, 5) AS n;

-- Same order as NEAR in Documents/SmartPark_prototipo_navegable.html.
INSERT INTO cercania (id_zona, codigo_puesto, orden)
SELECT z.id_zona, c.codigo, c.orden
FROM (VALUES
  ('Bloque A', 'A-01 A-02 A-03 B-10 B-11 A-04 C-01 C-02 B-12 A-05 C-03 B-13 A-06 C-04 B-14 C-05 B-15 C-06'),
  ('Bloque B', 'B-12 B-13 B-11 A-03 A-04 B-14 B-10 A-02 A-05 C-03 C-04 B-15 A-01 A-06 C-02 C-05 C-01 C-06'),
  ('Bloque C', 'A-05 A-06 B-15 B-14 A-04 C-05 C-06 B-13 C-04 A-03 B-12 C-03 A-02 B-11 C-02 A-01 B-10 C-01')
) AS plano(zona, puestos)
JOIN zona z ON z.nombre = plano.zona
CROSS JOIN LATERAL unnest(string_to_array(plano.puestos, ' ')) WITH ORDINALITY AS c(codigo, orden);

COMMIT;
