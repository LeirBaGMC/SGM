"""Llamadas a otros servicios EN NOMBRE del usuario: se reenvía su Access Token, así cada servicio aplica
sus propios permisos (el bot nunca ve más de lo que el usuario puede ver)."""

import httpx
from sgm_common.auth import AuthUser

from .config import settings

URLS = {
    "followup": lambda: settings.followup_url,
    "evidence": lambda: settings.evidence_url,
    "reports": lambda: settings.reports_url,
    "academic": lambda: settings.academic_url,
}


class ServicioNoDisponible(Exception):
    """El servicio respondió con error o no respondió."""

    def __init__(self, status: int, detalle: str = "") -> None:
        super().__init__(detalle)
        self.status = status
        self.detalle = detalle


async def llamar(
    user: AuthUser,
    servicio: str,
    metodo: str,
    ruta: str,
    query: dict | None = None,
    json: dict | None = None,
):
    url = URLS[servicio]().rstrip("/") + ruta
    try:
        async with httpx.AsyncClient(timeout=settings.timeout_servicios) as client:
            r = await client.request(
                metodo,
                url,
                params={k: v for k, v in (query or {}).items() if v is not None},
                json=json,
                headers={"Authorization": f"Bearer {user.access_token}", "Accept": "application/json"},
            )
    except httpx.HTTPError as exc:
        raise ServicioNoDisponible(0, str(exc)) from exc
    if r.status_code >= 400:
        try:
            detalle = r.json().get("detail", "")
        except ValueError:
            detalle = ""
        raise ServicioNoDisponible(r.status_code, detalle)
    return r.json() if r.content else None
