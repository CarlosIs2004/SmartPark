// Geometry of the plan of Documents/SmartPark_prototipo_navegable.html, which is
// also the source of the coordinates stored in parqueo_db. One metre is 4.4 units.
export const UNIDADES_POR_METRO = 4.4;
export const ANCHO = 350;
export const ALTO = 474;

export interface Punto {
  x: number;
  y: number;
}

export const CARRILES = [163, 267, 371];
const PASILLO_X = 6;
/** Lane each row opens to, and the point of the spot that faces it. */
const FILAS: Record<string, { carril: number; puerta: number }> = {
  A: { carril: 163, puerta: 140 },
  B: { carril: 163, puerta: 186 },
  C: { carril: 267, puerta: 290 },
};

export const aUnidades = ({ x, y }: Punto): Punto => ({
  x: x * UNIDADES_POR_METRO,
  y: y * UNIDADES_POR_METRO,
});
export const aMetros = ({ x, y }: Punto): Punto => ({
  x: x / UNIDADES_POR_METRO,
  y: y / UNIDADES_POR_METRO,
});

/** Where the vehicle appears once the gate goes up, in metres. */
export const ENTRADA = aMetros({ x: 62, y: 458 });

export const distancia = (a: Punto, b: Punto) =>
  Math.hypot(a.x - b.x, a.y - b.y);

interface Destino {
  codigo: string;
  coord_x: number;
  coord_y: number;
}

/**
 * Route along the lanes, in plan units. It serves the vehicle going in (RF-07)
 * and the driver walking back (RF-14): both end at the open side of the spot.
 */
export function rutaHasta(desdeMetros: Punto, puesto: Destino): Punto[] {
  const desde = aUnidades(desdeMetros);
  const fila = FILAS[puesto.codigo[0]];
  const x = puesto.coord_x * UNIDADES_POR_METRO;
  const carril = CARRILES.reduce((a, b) =>
    Math.abs(b - desde.y) < Math.abs(a - desde.y) ? b : a,
  );
  return [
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
}

/** Length of a route in metres. */
export const largo = (ruta: Punto[]) =>
  ruta
    .slice(1)
    .reduce((total, punto, i) => total + distancia(ruta[i], punto), 0) /
  UNIDADES_POR_METRO;

export function masCercano<T extends Destino>(punto: Punto, puestos: T[]) {
  return puestos.reduce((a, b) =>
    distancia(punto, { x: b.coord_x, y: b.coord_y }) <
    distancia(punto, { x: a.coord_x, y: a.coord_y })
      ? b
      : a,
  );
}

/** Moves a point in metres without leaving the plan. */
export const mover = (punto: Punto, dx: number, dy: number): Punto => ({
  x: limitar(punto.x + dx, 6 / UNIDADES_POR_METRO, 344 / UNIDADES_POR_METRO),
  y: limitar(punto.y + dy, 30 / UNIDADES_POR_METRO, 464 / UNIDADES_POR_METRO),
});
const limitar = (valor: number, minimo: number, maximo: number) =>
  Math.min(maximo, Math.max(minimo, valor));
