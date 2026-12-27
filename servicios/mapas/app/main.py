"""Mapas microservice: the parking plan and the routes to each spot."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app import plano, rutas
from app.base import crear_pool


@asynccontextmanager
async def ciclo_de_vida(app: FastAPI) -> AsyncIterator[None]:
    with crear_pool() as pool:
        pool.wait(timeout=30)  # does not start without its database
        app.state.pool = pool
        yield


app = FastAPI(title="SmartPark - Mapas", lifespan=ciclo_de_vida)
app.include_router(plano.router)
app.include_router(rutas.router)


def _error(estado: int, mensaje: str | list[str]) -> JSONResponse:
    """Same error body as the other services, which the web reads."""
    return JSONResponse(
        {
            "message": mensaje,
            "error": HTTPStatus(estado).phrase,
            "statusCode": estado,
        },
        status_code=estado,
    )


@app.exception_handler(HTTPException)
def error_http(_: Request, error: HTTPException) -> JSONResponse:
    return _error(error.status_code, error.detail)


@app.exception_handler(RequestValidationError)
def error_de_datos(_: Request, error: RequestValidationError) -> JSONResponse:
    return _error(400, [f"{e['loc'][-1]}: {e['msg']}" for e in error.errors()])


@app.exception_handler(Exception)
def error_interno(_: Request, __: Exception) -> JSONResponse:
    return _error(500, "Error interno")
