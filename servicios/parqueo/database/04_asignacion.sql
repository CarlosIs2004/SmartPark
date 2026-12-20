-- Nearest order of spots per destination, and the configurable rates and time limits.
BEGIN;

CREATE TABLE cercania (
  id_zona UUID NOT NULL REFERENCES zona(id_zona),
  id_puesto UUID NOT NULL REFERENCES puesto(id_puesto),
  orden INTEGER NOT NULL CHECK (orden > 0), -- 1 = nearest
  PRIMARY KEY (id_zona, id_puesto),
  UNIQUE (id_zona, orden)
);

-- Same order as NEAR in Documents/SmartPark_prototipo_navegable.html.
INSERT INTO cercania (id_zona, id_puesto, orden)
SELECT z.id_zona, p.id_puesto, c.orden
FROM (VALUES
  ('Bloque A', 'A-01 A-02 A-03 B-10 B-11 A-04 C-01 C-02 B-12 A-05 C-03 B-13 A-06 C-04 B-14 C-05 B-15 C-06'),
  ('Bloque B', 'B-12 B-13 B-11 A-03 A-04 B-14 B-10 A-02 A-05 C-03 C-04 B-15 A-01 A-06 C-02 C-05 C-01 C-06'),
  ('Bloque C', 'A-05 A-06 B-15 B-14 A-04 C-05 C-06 B-13 C-04 A-03 B-12 C-03 A-02 B-11 C-02 A-01 B-10 C-01')
) AS plano(zona, puestos)
JOIN zona z ON z.nombre = plano.zona
CROSS JOIN LATERAL unnest(string_to_array(plano.puestos, ' ')) WITH ORDINALITY AS c(codigo, orden)
JOIN puesto p ON p.codigo = c.codigo;

CREATE TABLE tarifa (
  id_tarifa UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  valor_fraccion DECIMAL(10,2) NOT NULL CHECK (valor_fraccion >= 0),
  minutos_fraccion INTEGER NOT NULL CHECK (minutos_fraccion > 0),
  valor_mensualidad DECIMAL(10,2) NOT NULL CHECK (valor_mensualidad >= 0),
  minutos_reserva INTEGER NOT NULL CHECK (minutos_reserva > 0),
  minutos_gracia INTEGER NOT NULL CHECK (minutos_gracia >= 0),
  vigente_desde TIMESTAMPTZ NOT NULL DEFAULT now(),
  vigente_hasta TIMESTAMPTZ
);
-- Only one rate can be in force.
CREATE UNIQUE INDEX uq_tarifa_vigente ON tarifa ((vigente_hasta IS NULL)) WHERE vigente_hasta IS NULL;

INSERT INTO tarifa (valor_fraccion, minutos_fraccion, valor_mensualidad, minutos_reserva, minutos_gracia)
VALUES (1.00, 60, 40.00, 5, 15);

COMMIT;
