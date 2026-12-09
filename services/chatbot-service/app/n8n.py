"""n8n como "cerebro" opcional del asistente (N8N_WEBHOOK_URL).

Se envía a n8n:  {"mensaje", "conversacionId", "usuario": {"id", "roles"}, "historial": [...],
                  "herramientas": [{"nombre", "descripcion", "cambiaDatos"}]}
n8n responde una de estas formas:
  {"respuesta": "texto", "botones": [...]}         → el bot muestra el texto (y botones PREGUNTA/ENLACE)
  {"herramienta": "consultar_avance"}             → el bot ejecuta esa herramienta con los permisos del usuario
  {"escalar": true}                                → la pregunta va a la bandeja del coordinador
Si n8n no está configurado, falla o tarda, se usan las reglas locales.
El Access Token del usuario NUNCA se envía a n8n: las herramientas se ejecutan dentro de SGM.
"""

import logging
from dataclasses import dataclass, field

import httpx
from sgm_common.auth import AuthUser

from .acciones import HERRAMIENTAS
from .config import settings

log = logging.getLogger(__name__)
TIPOS_BOTON_PERMITIDOS = {"PREGUNTA", "ENLACE"}


@dataclass
class DecisionN8n:
    respuesta: str | None = None
    botones: list[dict] = field(default_factory=list)
    herramienta: str | None = None
    escalar: bool = False


def herramientas_para(user: AuthUser) -> list[dict]:
    return [
        {"nombre": h.nombre, "descripcion": h.descripcion, "cambiaDatos": h.cambia_datos}
        for h in HERRAMIENTAS.values()
        if any(r in user.roles for r in h.roles)
    ]


def botones_validos(botones) -> list[dict]:
    """n8n solo puede proponer preguntas y enlaces internos (nunca confirmar acciones)."""
    salida = []
    for b in botones if isinstance(botones, list) else []:
        if not isinstance(b, dict) or b.get("tipo") not in TIPOS_BOTON_PERMITIDOS or not b.get("etiqueta"):
            continue
        if b["tipo"] == "ENLACE" and not str(b.get("ruta", "")).startswith("/"):
            continue
        salida.append(b)
    return salida[:4]


async def consultar(user: AuthUser, mensaje: str, conversacion_id: str, historial: list[dict]) -> DecisionN8n | None:
    if not settings.n8n_webhook_url:
        return None
    cuerpo = {
        "mensaje": mensaje,
        "conversacionId": conversacion_id,
        "usuario": {"id": user.sub, "roles": list(user.roles)},
        "historial": historial[-10:],
        "herramientas": herramientas_para(user),
    }
    headers = {"X-SGM-Token": settings.n8n_webhook_token} if settings.n8n_webhook_token else {}
    try:
        async with httpx.AsyncClient(timeout=settings.n8n_timeout) as client:
            r = await client.post(settings.n8n_webhook_url, json=cuerpo, headers=headers)
            r.raise_for_status()
            datos = r.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.warning("n8n no respondió, uso las reglas locales: %s", exc)
        return None
    if isinstance(datos, list) and datos:  # "Respond to Webhook" a veces devuelve una lista
        datos = datos[0]
    if not isinstance(datos, dict):
        return None
    nombre = datos.get("herramienta")
    if nombre:
        h = HERRAMIENTAS.get(nombre)
        if h and any(r in user.roles for r in h.roles):
            return DecisionN8n(herramienta=nombre)
        log.warning("n8n pidió una herramienta no permitida: %s", nombre)
        return None
    if datos.get("escalar"):
        return DecisionN8n(escalar=True)
    texto = datos.get("respuesta") or datos.get("output")
    if isinstance(texto, str) and texto.strip():
        return DecisionN8n(respuesta=texto.strip()[:4000], botones=botones_validos(datos.get("botones")))
    return None
