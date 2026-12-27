"""Routes along the lanes of the plan.

Lanes of Documents/SmartPark_prototipo_navegable.html, in plan units (4.4 = 1 m).
"""

from itertools import pairwise
from math import dist
from typing import NamedTuple

UNIDADES_POR_METRO = 4.4


class Punto(NamedTuple):
    x: float
    y: float


class Fila(NamedTuple):
    """Lane a row opens to, and the side of the spot that faces it."""

    carril: float
    puerta: float


CARRILES = (163, 267, 371)
PASILLO_X = 6
FILAS = {"A": Fila(163, 140), "B": Fila(163, 186), "C": Fila(267, 290)}

# Where the vehicle appears once the gate goes up, in metres.
ENTRADA = Punto(62 / UNIDADES_POR_METRO, 458 / UNIDADES_POR_METRO)


def ruta_hasta(desde_metros: Punto, codigo: str, coord_x: float) -> list[Punto] | None:
    """Route in metres, from a point to the open side of the spot.

    It serves the vehicle going in (RF-07) and the driver walking back (RF-14).
    None when the row of the spot has no known lane.
    """
    fila = FILAS.get(codigo[0])
    if fila is None:
        return None
    desde = Punto(*(valor * UNIDADES_POR_METRO for valor in desde_metros))
    x = coord_x * UNIDADES_POR_METRO
    carril = min(CARRILES, key=lambda y: abs(y - desde.y))

    ruta = [desde, Punto(desde.x, carril)]
    if carril != fila.carril:
        ruta += [Punto(PASILLO_X, carril), Punto(PASILLO_X, fila.carril)]
    ruta += [Punto(x, fila.carril), Punto(x, fila.puerta)]
    return [Punto(p.x / UNIDADES_POR_METRO, p.y / UNIDADES_POR_METRO) for p in ruta]


def largo(ruta: list[Punto]) -> float:
    """Length of a route in metres."""
    return sum(dist(a, b) for a, b in pairwise(ruta))
