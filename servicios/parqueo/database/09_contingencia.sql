-- Stays written on paper while the system was down, entered later (RN-10).
ALTER TABLE estancia ADD COLUMN es_contingencia BOOLEAN NOT NULL DEFAULT FALSE;
