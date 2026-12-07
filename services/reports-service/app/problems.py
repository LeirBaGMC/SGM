"""Errores en formato application/problem+json (RFC 7807)."""

import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


def problem(status: int, title: str, detail: str | None, instance: str, code: str | None = None) -> JSONResponse:
    body = {"type": "about:blank", "title": title, "status": status, "detail": detail, "instance": instance}
    if code:
        body["code"] = code
    return JSONResponse(body, status_code=status, media_type="application/problem+json")


class BusinessError(HTTPException):
    """raise BusinessError(409, 'PERFIL_INCOMPLETO', 'Completa tu perfil antes de inscribirte')"""

    def __init__(self, status: int, code: str, detail: str) -> None:
        super().__init__(status, detail)
        self.code = code


def install(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        return problem(
            exc.status_code, str(exc.status_code), str(exc.detail), request.url.path, getattr(exc, "code", None)
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        detail = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())
        return problem(400, "Datos inválidos", detail, request.url.path)

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception):
        logging.getLogger(__name__).error("Error en reportes: %s", type(exc).__name__)
        return problem(500, "Error interno", "No se pudo completar la solicitud.", request.url.path)
