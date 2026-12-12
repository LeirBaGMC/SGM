from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sgm_common.auth import AuthUser
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

Data = dict[str, Any]


def instant(value: str | None) -> datetime | None:
    if value is None:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(UTC)


# Una actividad pendiente "por vencer" vence dentro de estos días (business-rules §8).
DIAS_POR_VENCER = 7


@dataclass(frozen=True)
class Filters:
    programaId: str | None = None
    convocatoriaId: str | None = None
    cursoId: str | None = None
    desde: datetime | None = None
    hasta: datetime | None = None

    def matches(self, row: Data) -> bool:
        return all(
            value is None or row.get(key) == value
            for key, value in (
                ("programaId", self.programaId),
                ("convocatoriaId", self.convocatoriaId),
                ("cursoId", self.cursoId),
            )
        )

    def in_period(self, value: str) -> bool:
        when = instant(value)
        return (
            when is not None
            and (self.desde is None or when >= self.desde)
            and (self.hasta is None or when <= self.hasta)
        )


class Snapshot:
    def __init__(self, kinds: dict[str, dict[str, Data]]) -> None:
        self.kinds = kinds

    @classmethod
    async def load(cls, conn: AsyncConnection) -> "Snapshot":
        kinds: dict[str, dict[str, Data]] = defaultdict(dict)
        records = await conn.execute(text("SELECT kind,id,data FROM report_projection ORDER BY kind,id"))
        for kind, key, data in records:
            kinds[kind][key] = data
        return cls(kinds)

    def rows(self, kind: str) -> dict[str, Data]:
        return self.kinds.get(kind, {})

    def get(self, kind: str, key: str | None) -> Data:
        return self.rows(kind).get(key or "", {})

    def enrollment(self, key: str, row: Data) -> Data:
        tutor = self.get("tutor", key)
        return {
            **row,
            "inscripcionId": key,
            "tutorId": tutor.get("tutorId", row.get("tutorId")),
            "active": key not in self.rows("cancelled"),
        }

    def can_read(self, user: AuthUser, row: Data, *, personal: bool = True) -> bool:
        coordinators = self.get("coordinators", row["programaId"]).get("coordinadorIds", [])
        return (
            "admin" in user.roles
            or ("coordinador" in user.roles and user.sub in coordinators)
            or ("tutor" in user.roles and row["active"] and user.sub == row.get("tutorId"))
            or (personal and "postulante" in user.roles and user.sub == row["postulanteId"])
        )

    def scoped(self, user: AuthUser, filters: Filters, *, personal: bool = True) -> list[Data]:
        return [
            row
            for key, value in self.rows("enrollment").items()
            if filters.matches(row := self.enrollment(key, value)) and self.can_read(user, row, personal=personal)
        ]

    def contact(self, key: str | None) -> Data:
        return self.get("user", key) or self.get("applicant", key)

    def name(self, key: str | None) -> str:
        row = self.contact(key)
        full_name = " ".join(filter(None, (row.get("nombres"), row.get("apellidos")))).strip()
        return full_name or row.get("email") or key or ""

    def program(self, enrollment: Data) -> str:
        return self.get("call", enrollment["convocatoriaId"]).get("programaNombre") or enrollment["programaId"]

    def followups(self, ids: set[str], filters: Filters) -> list[Data]:
        return [
            {**row, **self.get("response", key), "seguimientoId": key}
            for key, row in self.rows("followup").items()
            if row["inscripcionId"] in ids and filters.in_period(row["fechaHora"])
        ]

    def activity_ids(self, enrollment: Data) -> set[str]:
        return {
            key
            for key, value in self.rows("activity").items()
            if value["cursoId"] == enrollment["cursoId"] and not value["eliminada"]
        }

    def pending(self, enrollment: Data, approved: set[tuple[str, str]]) -> int:
        return sum(
            (enrollment["inscripcionId"], activity) not in approved for activity in self.activity_ids(enrollment)
        )

    def progress(self, row: Data) -> Data:
        return self.get("progress", row["inscripcionId"])

    def risk(self, row: Data) -> str:
        return self.get("risk", row["inscripcionId"]).get("nivel", "SIN_RIESGO")

    def active_courses(self, user: AuthUser, rows: list[Data], filters: Filters, now: datetime) -> int:
        visible = {i["cursoId"] for i in rows if i["active"]}
        count = 0
        for key, course in self.rows("course").items():
            if not filters.matches({**course, "cursoId": key}) or not course.get("activo"):
                continue
            program = self.get("coordinators", course["programaId"])
            authorized = (
                key in visible
                or "admin" in user.roles
                or ("coordinador" in user.roles and user.sub in program.get("coordinadorIds", []))
            )
            start, deadline = instant(course["fechaInicio"]), instant(course["fechaLimite"])
            if authorized and start is not None and deadline is not None and start <= now <= deadline:
                count += 1
        return count

    def dashboard(self, user: AuthUser, filters: Filters, now: datetime, hours: float) -> Data:
        rows = self.scoped(user, filters)
        active = [row for row in rows if row["active"]]
        progress = [self.progress(row) for row in active]
        risks = [self.risk(row) for row in active]
        approved = {
            (review["inscripcionId"], review["actividadId"])
            for review in self.rows("review").values()
            if review["estado"] == "APROBADA"
        }
        followups = self.followups({row["inscripcionId"] for row in rows}, filters)
        cutoff = now - timedelta(hours=hours)
        return {
            "generadoEn": now,
            "filtros": vars(filters),
            "totalPostulantes": len({row["postulanteId"] for row in active}),
            "cursosActivos": self.active_courses(user, rows, filters, now),
            "postulantesAprobados": sum(bool(row.get("aprobado")) for row in progress),
            "postulantesEnRiesgo": {"alto": risks.count("ALTO"), "medio": risks.count("MEDIO")},
            "porcentajeCumplimiento": round(sum(row.get("avance", 0) for row in progress) / len(active), 2)
            if active
            else 0,
            "actividadesPendientes": sum(self.pending(row, approved) for row in active),
            "seguimientosRealizados": len(followups),
            "seguimientosSinRespuesta": sum(
                bool(
                    row.get("requiereRespuesta")
                    and not row.get("fechaRespuesta")
                    and instant(row["fechaHora"]) <= cutoff
                )
                for row in followups
            ),
            "graficos": self.charts(active, followups, now, cutoff),
        }

    def charts(self, active: list[Data], followups: list[Data], now: datetime, cutoff: datetime) -> Data:
        """Series de los gráficos del dashboard, con el mismo alcance y filtros que los indicadores."""
        programs: dict[str, Data] = {}
        for row in active:
            item = programs.setdefault(
                row["programaId"],
                {"programaId": row["programaId"], "nombre": self.program(row), "ids": set(), "avance": []},
            )
            item["ids"].add(row["postulanteId"])
            item["avance"].append(self.progress(row).get("avance", 0))
        by_program = sorted(
            (
                {
                    "programaId": item["programaId"],
                    "nombre": item["nombre"],
                    "postulantes": len(item["ids"]),
                    "avancePromedio": round(sum(item["avance"]) / len(item["avance"]), 2),
                }
                for item in programs.values()
            ),
            key=lambda item: (-item["postulantes"], item["nombre"]),
        )

        enrollments = {row["inscripcionId"]: row for row in active}
        tutors: dict[str, Data] = {}
        for row in followups:
            tutor = row.get("tutorId") or enrollments.get(row["inscripcionId"], {}).get("tutorId")
            if not tutor:
                continue
            item = tutors.setdefault(
                tutor, {"tutorId": tutor, "nombre": self.name(tutor), "seguimientos": 0, "sinRespuesta": 0}
            )
            item["seguimientos"] += 1
            item["sinRespuesta"] += bool(
                row.get("requiereRespuesta") and not row.get("fechaRespuesta") and instant(row["fechaHora"]) <= cutoff
            )
        by_tutor = sorted(tutors.values(), key=lambda item: (-item["seguimientos"], item["nombre"]))

        # Primera carga de la evidencia aprobada de cada actividad (la revisión y la carga comparten evidenciaId).
        delivered: dict[tuple[str, str], datetime | None] = {}
        for key, review in self.rows("review").items():
            if review["estado"] != "APROBADA":
                continue
            pair = (review["inscripcionId"], review["actividadId"])
            loaded = instant(self.get("upload", key).get("fechaCarga")) or instant(review.get("fechaRevision"))
            previous = delivered.get(pair)
            delivered[pair] = loaded if previous is None or (loaded is not None and loaded < previous) else previous
        dates = {"aTiempo": 0, "tarde": 0, "vencidas": 0, "porVencer": 0, "enPlazo": 0}
        soon = now + timedelta(days=DIAS_POR_VENCER)
        for row in active:
            for activity in self.activity_ids(row):
                extension = self.get("deadline_extension", row["inscripcionId"]).get("fechaLimite")
                activity_deadline = self.get("activity", activity).get("fechaLimite")
                deadline = instant(extension or activity_deadline or row.get("fechaLimite"))
                pair = (row["inscripcionId"], activity)
                if pair in delivered:
                    loaded = delivered[pair]
                    dates["tarde" if deadline and loaded and loaded > deadline else "aTiempo"] += 1
                elif deadline and deadline < now:
                    dates["vencidas"] += 1
                elif deadline and deadline <= soon:
                    dates["porVencer"] += 1
                else:
                    dates["enPlazo"] += 1
        completed = dates["aTiempo"] + dates["tarde"]
        return {
            "porPrograma": by_program,
            "porTutor": by_tutor,
            "actividades": {
                "completadas": completed,
                "pendientes": dates["vencidas"] + dates["porVencer"] + dates["enPlazo"],
            },
            "fechas": dates,
        }
