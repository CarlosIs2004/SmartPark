-- Images of the entrance and exit cameras, kept while the stay is open (RF-02, RF-11).
CREATE TABLE imagen_estancia (
  id_estancia UUID NOT NULL REFERENCES estancia(id_estancia),
  momento VARCHAR(10) NOT NULL CHECK (momento IN ('ENTRADA', 'SALIDA')),
  contenido BYTEA NOT NULL, -- JPEG
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id_estancia, momento)
);
