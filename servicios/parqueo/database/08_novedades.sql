-- Reports sent by the driver, with their review and solution (RF-23).
BEGIN;

ALTER TABLE incidencia DROP CONSTRAINT incidencia_estado_check;
ALTER TABLE incidencia ADD CONSTRAINT incidencia_estado_check
  CHECK (estado IN ('PENDIENTE', 'EN_REVISION', 'RESUELTA'));
ALTER TABLE incidencia ADD COLUMN solucion VARCHAR(300);

-- System alerts are not repeated while open. A driver can send several reports.
DROP INDEX uq_incidencia_pendiente;
CREATE UNIQUE INDEX uq_alerta_abierta ON incidencia (id_estancia, id_puesto, tipo)
  WHERE estado <> 'RESUELTA' AND origen = 'SISTEMA';

COMMIT;
