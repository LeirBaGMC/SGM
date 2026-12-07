"""Lectura periódica de parámetros; conserva la última lectura válida ante un fallo."""

import asyncio
import logging
import time

import httpx

from .config import settings

log = logging.getLogger(__name__)


class AcademicParameters:
    def __init__(self) -> None:
        self.hours = 72.0
        self.expires = 0.0
        self.lock = asyncio.Lock()

    async def unanswered_hours(self) -> float:
        async with self.lock:
            if time.monotonic() < self.expires:
                return self.hours
            self.expires = time.monotonic() + settings.parameters_ttl_seconds
            if not settings.internal_token:
                return self.hours
            try:
                async with httpx.AsyncClient(timeout=2) as client:
                    response = await client.get(
                        settings.academic_url.rstrip("/") + "/internal/v1/parametros",
                        headers={"X-Internal-Token": settings.internal_token},
                    )
                    response.raise_for_status()
                    for item in response.json()["items"]:
                        if item["clave"] == "HORAS_SEGUIMIENTO_SIN_RESPUESTA":
                            hours = float(item["valor"])
                            if 0 < hours < float("inf"):
                                self.hours = hours
                            break
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                log.warning("No se pudieron actualizar los parametros de academic.")
            return self.hours


parameters = AcademicParameters()
