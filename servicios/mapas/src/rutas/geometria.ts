// Lanes of the plan of Documents/SmartPark_prototipo_navegable.html, in plan
// units (4.4 = 1 m). Moved from web/src/mapa/plano.ts.
export const UNIDADES_POR_METRO = 4.4;

export interface Punto {
  x: number;
  y: number;
}

const CARRILES = [163, 267, 371];
const PASILLO_X = 6;
/** Lane each row opens to, and the point of the spot that faces it. */
const FILAS: Record<string, { carril: number; puerta: number }> = {
  A: { carril: 163, puerta: 140 },
  B: { carril: 163, puerta: 186 },
  C: { carril: 267, puerta: 290 },
};

/** Where the vehicle appears once the gate goes up, in metres. */
export const ENTRADA: Punto = {
  x: 62 / UNIDADES_POR_METRO,
  y: 458 / UNIDADES_POR_METRO,
};

const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Route along the lanes, in metres. It serves the vehicle going in (RF-07) and
 * the driver walking back (RF-14): both end at the open side of the spot.
 * Undefined when the spot row has no known lane.
 */
export function rutaHasta(
  desdeMetros: Punto,
  puesto: { codigo: string; coord_x: number },
): Punto[] | undefined {
  const fila = FILAS[puesto.codigo[0]];
  if (!fila) return undefined;
  const desde = {
    x: desdeMetros.x * UNIDADES_POR_METRO,
    y: desdeMetros.y * UNIDADES_POR_METRO,
  };
  const x = puesto.coord_x * UNIDADES_POR_METRO;
  const carril = CARRILES.reduce((a, b) =>
    Math.abs(b - desde.y) < Math.abs(a - desde.y) ? b : a,
  );
  const ruta = [
    desde,
    { x: desde.x, y: carril },
    ...(carril === fila.carril
      ? []
      : [
          { x: PASILLO_X, y: carril },
          { x: PASILLO_X, y: fila.carril },
        ]),
    { x, y: fila.carril },
    { x, y: fila.puerta },
  ];
  return ruta.map(({ x, y }) => ({
    x: x / UNIDADES_POR_METRO,
    y: y / UNIDADES_POR_METRO,
  }));
}

/** Length of a route in metres. */
export const largo = (ruta: Punto[]) =>
  ruta
    .slice(1)
    .reduce((total, punto, i) => total + distancia(ruta[i], punto), 0);
