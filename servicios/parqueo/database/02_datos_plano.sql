-- Fictional plan taken from Documents/SmartPark_prototipo_navegable.html (4.4 px = 1 m).
BEGIN;

INSERT INTO zona (nombre, es_destino, coord_x, coord_y) VALUES
  ('Bloque A', TRUE, 65 / 4.4, 39 / 4.4),
  ('Bloque B', TRUE, 176 / 4.4, 39 / 4.4),
  ('Bloque C', TRUE, 286 / 4.4, 39 / 4.4),
  ('Vestíbulo', FALSE, 268 / 4.4, 418 / 4.4);

-- Six spots per row, 55 px apart; each point is the centre of the spot.
INSERT INTO puesto (id_zona, codigo, coord_x, coord_y)
SELECT z.id_zona,
       fila.letra || '-' || lpad((fila.primero + n)::text, 2, '0'),
       (14 + 55 * n + 24.5) / 4.4,
       (fila.y + 29) / 4.4
FROM (VALUES ('A', 1, 82), ('B', 10, 186), ('C', 1, 290)) AS fila(letra, primero, y)
JOIN zona z ON z.nombre = 'Bloque ' || fila.letra
CROSS JOIN generate_series(0, 5) AS n;

COMMIT;
