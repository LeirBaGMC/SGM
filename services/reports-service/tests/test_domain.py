from datetime import UTC, datetime

from app.domain import Filters, Snapshot
from sgm_common.auth import AuthUser


def user(sub, role):
    return AuthUser(sub, sub, (role,), "test")


def test_scope_and_indicators():
    data = Snapshot(
        {
            "enrollment": {
                "e1": {"postulanteId": "a", "tutorId": "t", "programaId": "p", "cursoId": "c", "convocatoriaId": "v"},
                "e2": {"postulanteId": "a", "tutorId": "t", "programaId": "p", "cursoId": "c", "convocatoriaId": "v"},
                "e3": {"postulanteId": "b", "tutorId": "t", "programaId": "q", "cursoId": "c", "convocatoriaId": "v"},
            },
            "cancelled": {"e2": {}},
            "tutor": {"e1": {"tutorId": "new"}},
            "coordinators": {"p": {"coordinadorIds": ["coord"]}},
            "course": {
                "c": {
                    "programaId": "p",
                    "convocatoriaId": "v",
                    "activo": True,
                    "fechaInicio": "2026-01-01T00:00:00Z",
                    "fechaLimite": "2027-01-01T00:00:00Z",
                }
            },
            "activity": {"x": {"cursoId": "c", "eliminada": False}, "y": {"cursoId": "c", "eliminada": False}},
            "review": {
                "r1": {"estado": "APROBADA", "inscripcionId": "e1", "actividadId": "x"},
                "r2": {"estado": "APROBADA", "inscripcionId": "e1", "actividadId": "x"},
            },
            "progress": {"e1": {"avance": 75, "aprobado": True}},
            "risk": {"e1": {"nivel": "MEDIO"}, "e2": {"nivel": "ALTO"}},
            "followup": {
                "s1": {"inscripcionId": "e1", "fechaHora": "2026-07-01T00:00:00Z", "requiereRespuesta": True},
                "s2": {"inscripcionId": "e1", "fechaHora": "2026-07-01T00:00:00Z", "requiereRespuesta": True},
            },
            "response": {"s2": {"fechaRespuesta": "2026-07-01T00:00:01Z"}},
        }
    )
    assert [i["inscripcionId"] for i in data.scoped(user("t", "tutor"), Filters())] == ["e3"]
    assert not data.scoped(user("a", "postulante"), Filters(), personal=False)
    values = data.dashboard(user("coord", "coordinador"), Filters(), datetime(2026, 7, 4, tzinfo=UTC), 72)
    assert {k: v for k, v in values.items() if k not in {"generadoEn", "filtros", "graficos"}} == {
        "totalPostulantes": 1,
        "cursosActivos": 1,
        "postulantesAprobados": 1,
        "postulantesEnRiesgo": {"alto": 0, "medio": 1},
        "porcentajeCumplimiento": 75,
        "actividadesPendientes": 1,
        "seguimientosRealizados": 2,
        "seguimientosSinRespuesta": 1,
    }


def test_name_uses_email_when_names_are_empty():
    data = Snapshot(
        {
            "user": {
                "u1": {"nombres": "", "apellidos": None, "email": "alex@example.test"},
                "u2": {"nombres": "Alex", "apellidos": "Carrion", "email": "alex@example.test"},
            }
        }
    )
    assert data.name("u1") == "alex@example.test"
    assert data.name("u2") == "Alex Carrion"
    assert data.name("missing") == "missing"


def test_chart_series():
    data = Snapshot(
        {
            "enrollment": {
                "e1": {"postulanteId": "a", "tutorId": "t1", "programaId": "p", "cursoId": "c", "convocatoriaId": "v"},
                "e2": {"postulanteId": "b", "tutorId": "t2", "programaId": "q", "cursoId": "c", "convocatoriaId": "w"},
            },
            "coordinators": {"p": {"coordinadorIds": ["coord"]}, "q": {"coordinadorIds": ["coord"]}},
            "call": {"v": {"programaNombre": "Software"}, "w": {"programaNombre": "Datos"}},
            "user": {"t1": {"nombres": "Tina", "apellidos": "Uno"}, "t2": {"nombres": "Toño", "apellidos": "Dos"}},
            "activity": {
                "x": {"cursoId": "c", "eliminada": False, "fechaLimite": "2026-07-01T00:00:00Z"},
                "y": {"cursoId": "c", "eliminada": False, "fechaLimite": "2026-07-08T00:00:00Z"},
                "z": {"cursoId": "c", "eliminada": False, "fechaLimite": "2026-09-01T00:00:00Z"},
            },
            "upload": {
                "ev1": {"fechaCarga": "2026-06-30T00:00:00Z"},
                "ev2": {"fechaCarga": "2026-07-02T00:00:00Z"},
            },
            "review": {
                "ev1": {"estado": "APROBADA", "inscripcionId": "e1", "actividadId": "x"},
                "ev2": {"estado": "APROBADA", "inscripcionId": "e2", "actividadId": "x"},
                "ev3": {"estado": "RECHAZADA", "inscripcionId": "e2", "actividadId": "y"},
            },
            "progress": {"e1": {"avance": 40}, "e2": {"avance": 20}},
            "followup": {
                "s1": {
                    "inscripcionId": "e1",
                    "tutorId": "t1",
                    "fechaHora": "2026-07-01T00:00:00Z",
                    "requiereRespuesta": True,
                },
                "s2": {"inscripcionId": "e1", "tutorId": "t1", "fechaHora": "2026-07-03T00:00:00Z"},
                "s3": {"inscripcionId": "e2", "tutorId": "t2", "fechaHora": "2026-07-03T00:00:00Z"},
            },
        }
    )
    now = datetime(2026, 7, 4, tzinfo=UTC)
    charts = data.dashboard(user("coord", "coordinador"), Filters(), now, 72)["graficos"]
    assert charts["porPrograma"] == [
        {"programaId": "q", "nombre": "Datos", "postulantes": 1, "avancePromedio": 20},
        {"programaId": "p", "nombre": "Software", "postulantes": 1, "avancePromedio": 40},
    ]
    assert charts["porTutor"] == [
        {"tutorId": "t1", "nombre": "Tina Uno", "seguimientos": 2, "sinRespuesta": 1},
        {"tutorId": "t2", "nombre": "Toño Dos", "seguimientos": 1, "sinRespuesta": 0},
    ]
    # x: e1 a tiempo, e2 tarde. y vence en 4 días (por vencer) en ambas. z en plazo en ambas.
    assert charts["fechas"] == {"aTiempo": 1, "tarde": 1, "vencidas": 0, "porVencer": 2, "enPlazo": 2}
    assert charts["actividades"] == {"completadas": 2, "pendientes": 4}
    # Un tutor solo ve las series de sus propias inscripciones.
    mine = data.dashboard(user("t2", "tutor"), Filters(), now, 72)["graficos"]
    assert [t["tutorId"] for t in mine["porTutor"]] == ["t2"]
    assert [p["programaId"] for p in mine["porPrograma"]] == ["q"]


def test_extension_changes_deadline_only_for_its_enrollment():
    snapshot = Snapshot(
        {
            "activity": {"a": {"cursoId": "c", "eliminada": False, "fechaLimite": "2026-07-01T00:00:00Z"}},
            "deadline_extension": {"e1": {"fechaLimite": "2026-08-01T00:00:00Z"}},
        }
    )
    rows = [
        {"inscripcionId": key, "programaId": "p", "convocatoriaId": "v", "cursoId": "c", "postulanteId": key}
        for key in ("e1", "e2")
    ]
    now = datetime(2026, 7, 4, tzinfo=UTC)
    dates = snapshot.charts(rows, [], now, now)["fechas"]
    assert dates == {"aTiempo": 0, "tarde": 0, "vencidas": 1, "porVencer": 0, "enPlazo": 1}
