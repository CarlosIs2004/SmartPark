from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel

from app.base import Base

router = APIRouter()


class Zona(BaseModel):
    id_zona: UUID
    nombre: str
    es_destino: bool
    coord_x: float
    coord_y: float


class Puesto(BaseModel):
    codigo: str
    zona: str
    coord_x: float
    coord_y: float


class Plano(BaseModel):
    zonas: list[Zona]
    puestos: list[Puesto]
    # For each active destination, spot codes from nearest to farthest.
    cercania: dict[UUID, list[str]]


@router.get("/plano")
def obtener_plano(base: Base) -> Plano:
    """Static plan: active zones, spot locations and nearest order. No spot states."""
    zonas = base.execute(
        """SELECT id_zona, nombre, es_destino, coord_x, coord_y
           FROM zona WHERE estado = 'ACTIVA' ORDER BY nombre"""
    ).fetchall()
    puestos = base.execute(
        """SELECT p.codigo, z.nombre AS zona, p.coord_x, p.coord_y
           FROM ubicacion_puesto p JOIN zona z USING (id_zona) ORDER BY p.codigo"""
    ).fetchall()
    cercania = base.execute(
        """SELECT c.id_zona, array_agg(c.codigo_puesto ORDER BY c.orden) AS codigos
           FROM cercania c JOIN zona z USING (id_zona)
           WHERE z.estado = 'ACTIVA' GROUP BY c.id_zona ORDER BY c.id_zona"""
    ).fetchall()
    return Plano(
        zonas=[Zona(**fila) for fila in zonas],
        puestos=[Puesto(**fila) for fila in puestos],
        cercania={fila["id_zona"]: fila["codigos"] for fila in cercania},
    )
