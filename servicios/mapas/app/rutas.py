from math import floor
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.base import Base
from app.geometria import ENTRADA, Punto, largo, ruta_hasta

router = APIRouter()

Metros = Annotated[float | None, Query(allow_inf_nan=False)]


class PuntoDeRuta(BaseModel):
    x: float
    y: float


class Ruta(BaseModel):
    codigo: str
    puntos: list[PuntoDeRuta]
    largo_m: float


def redondear(valor: float) -> float:
    """Two decimals, halves up. round() sends halves to the even digit."""
    return floor(valor * 100 + 0.5) / 100


@router.get("/rutas/{codigo}")
def obtener_ruta(codigo: str, base: Base, x: Metros = None, y: Metros = None) -> Ruta:
    """Route to a spot, in metres. Without x and y it starts at the entrance."""
    if (x is None) != (y is None):
        raise HTTPException(400, "Envíe x e y juntos")
    puesto = base.execute(
        "SELECT coord_x FROM ubicacion_puesto WHERE codigo = %s", [codigo]
    ).fetchone()
    origen = ENTRADA if x is None or y is None else Punto(x, y)
    puntos = puesto and ruta_hasta(origen, codigo, float(puesto["coord_x"]))
    if not puntos:
        raise HTTPException(404, "Puesto no encontrado")
    return Ruta(
        codigo=codigo,
        puntos=[PuntoDeRuta(x=redondear(p.x), y=redondear(p.y)) for p in puntos],
        largo_m=redondear(largo(puntos)),
    )
