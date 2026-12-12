"""Cada tipo conserva su última versión, incluidos los fragmentos del agregado."""

import json

from sgm_common.events import Envelope
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

KINDS = {
    "usuario.registrado.v1": "user",
    "usuario.actualizado.v1": "user",
    "postulante.registrado.v1": "applicant",
    "inscripcion.creada.v1": "enrollment",
    "inscripcion.cancelada.v1": "cancelled",
    "plazo.prorrogado.v1": "deadline_extension",
    "tutor.asignado.v1": "tutor",
    "tutor.reasignado.v1": "tutor",
    "curso.actualizado.v1": "course",
    "convocatoria.publicada.v1": "call",
    "actividad.actualizada.v1": "activity",
    "evidencia.cargada.v1": "upload",
    "evidencia.aprobada.v1": "review",
    "evidencia.rechazada.v1": "review",
    "seguimiento.registrado.v1": "followup",
    "seguimiento.respondido.v1": "response",
    "caso.actualizado.v1": "case",
    "avance.actualizado.v1": "progress",
    "riesgo.cambiado.v1": "risk",
    "programa.coordinadores.actualizados.v1": "coordinators",
}
EVIDENCE = {"upload", "review"}
FOLLOWUP = {"followup", "response", "case", "progress", "risk"}


async def apply(event: Envelope, conn: AsyncConnection) -> None:
    kind = KINDS.get(event.eventType)
    if kind is None:
        return
    owner = "evidence" if kind in EVIDENCE else "followup" if kind in FOLLOWUP else "academic"
    if event.producer != f"{owner}-service":
        raise ValueError("Productor inesperado")
    data = dict(event.data)
    if kind == "review":
        data["estado"] = "APROBADA" if event.eventType == "evidencia.aprobada.v1" else "RECHAZADA"
    await conn.execute(
        text(
            "INSERT INTO report_projection (kind,id,version,data) "
            "VALUES (:kind,:id,:version,CAST(:data AS jsonb)) "
            "ON CONFLICT (kind,id) DO UPDATE SET version=excluded.version,data=excluded.data "
            "WHERE report_projection.version < excluded.version"
        ),
        {"kind": kind, "id": event.aggregateId, "version": event.aggregateVersion, "data": json.dumps(data)},
    )
