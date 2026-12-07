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
    assert {k: v for k, v in values.items() if k not in {"generadoEn", "filtros"}} == {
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
