"""Access to mapas_db, the database only this service uses."""

import os
from collections.abc import Iterator
from typing import Annotated, Any

from fastapi import Depends, Request
from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool


def datos_conexion() -> dict[str, Any]:
    return {
        "host": os.getenv("DB_HOST", "127.0.0.1"),
        "port": int(os.getenv("DB_PORT", "5437")),
        "user": os.getenv("DB_USER", "mapas"),
        "password": os.environ["DB_PASSWORD"],
        "dbname": os.getenv("DB_NAME", "mapas_db"),
    }


def crear_pool() -> ConnectionPool:
    return ConnectionPool(
        kwargs={**datos_conexion(), "row_factory": dict_row},
        min_size=1,
        max_size=10,
        timeout=5,
        # Replaces connections lost when the database restarts.
        check=ConnectionPool.check_connection,
        open=False,
    )


def conexion(request: Request) -> Iterator[Connection[DictRow]]:
    with request.app.state.pool.connection() as abierta:
        yield abierta


Base = Annotated[Connection[DictRow], Depends(conexion)]
