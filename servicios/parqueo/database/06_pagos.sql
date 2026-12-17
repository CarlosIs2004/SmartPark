-- Payments of a stay, and the time limits that depend on them.
BEGIN;

-- Time the fee is calculated to: frozen while the attendant collects the money.
ALTER TABLE estancia ADD COLUMN fecha_hora_corte TIMESTAMPTZ;
-- End of the grace period after the last payment (RN-08).
ALTER TABLE estancia ADD COLUMN fecha_limite_salida TIMESTAMPTZ;

-- A stay has more than one payment when the grace period ran out.
CREATE TABLE pago (
  id_pago UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_estancia UUID NOT NULL REFERENCES estancia(id_estancia),
  id_tarifa UUID NOT NULL REFERENCES tarifa(id_tarifa),
  minutos_cobrados INTEGER NOT NULL CHECK (minutos_cobrados >= 0),
  monto DECIMAL(10,2) NOT NULL CHECK (monto >= 0),
  metodo VARCHAR(20) NOT NULL CHECK (metodo IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')),
  referencia VARCHAR(50),
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_pago_estancia ON pago (id_estancia);

COMMIT;
