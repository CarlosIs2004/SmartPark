import os
from pathlib import Path

import psycopg
import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient

RAIZ = Path(__file__).parent.parent
load_dotenv(RAIZ / ".env")  # variables already set win
# The database name is fixed so a test run can never erase mapas_db.
os.environ["DB_NAME"] = "mapas_test"

from app.base import datos_conexion
from app.main import app


@pytest.fixture(scope="module")
def db():
    """Connection to mapas_test, rebuilt from the real SQL files."""
    with psycopg.connect(**datos_conexion(), autocommit=True) as conexion:
        conexion.execute("DROP SCHEMA public CASCADE")
        conexion.execute("CREATE SCHEMA public")
        for archivo in sorted((RAIZ / "database").glob("*.sql")):
            if not archivo.name.startswith("00_"):
                conexion.execute(archivo.read_text(encoding="utf-8"))
        yield conexion


@pytest.fixture(scope="module")
def cliente(db):
    with TestClient(app) as cliente:
        yield cliente
