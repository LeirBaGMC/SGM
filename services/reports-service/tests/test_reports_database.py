import os
import shutil
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from app import routes
from app.exports import MATRIX, TRACE
from app.main import app
from app.projections import apply
from openpyxl import load_workbook
from sgm_common.auth import get_verifier
from sgm_common.events import create_event, process_with_inbox
from sgm_common.testing import TestAuth
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine

DB = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DB, reason="Configura TEST_DATABASE_URL para integrar PostgreSQL")


@pytest.mark.asyncio
async def test_reports_with_postgres(monkeypatch, tmp_path):
    target = make_url(DB)
    assert target.host in ("localhost", "127.0.0.1") and target.database == "reports_test"
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=Path(__file__).resolve().parents[1],
        env={**os.environ, "DATABASE_URL": DB},
        check=True,
    )
    engine = create_async_engine(DB)
    monkeypatch.setattr(routes, "engine", engine)
    auth = TestAuth()
    app.dependency_overrides[get_verifier] = lambda: auth
    user = str(uuid4())
    user = user[:14] + "7" + user[15:19] + "f" + user[20:]
    tutor, old, coordinator, guest, program, call, course, enrollment, activity, evidence, follow, case = (
        str(uuid4()) for _ in range(12)
    )

    def event(name, key, version, data, producer="academic"):
        return create_event(name + ".v1", producer + "-service", key, version, data)

    async def put(e):
        return await process_with_inbox(e.model_dump_json().encode(), engine.begin, apply, max_attempts=1)

    try:
        update = event(
            "usuario.actualizado",
            user,
            2,
            {
                "usuarioId": user,
                "nombres": "Ana",
                "apellidos": "Reportes",
                "email": "x@example.test",
                "roles": ["postulante"],
            },
        )
        assert await put(update) == "ack"
        assert await put(update) == "duplicate"
        for key, name in [(user, "Nombre anterior"), (tutor, "Tutor Visible"), (old, "Tutor Viejo")]:
            assert await put(event("usuario.registrado", key, 1, {"nombres": name, "email": "x@example.test"})) == "ack"
        assert (
            await put(event("programa.coordinadores.actualizados", program, 2, {"coordinadorIds": [coordinator]}))
            == "ack"
        )
        assert await put(event("programa.coordinadores.actualizados", program, 1, {"coordinadorIds": [guest]})) == "ack"
        assert await put(event("tutor.reasignado", enrollment, 3, {"tutorId": tutor})) == "ack"
        inscribed = event(
            "inscripcion.creada",
            enrollment,
            1,
            {
                "postulanteId": user,
                "tutorId": old,
                "programaId": program,
                "convocatoriaId": call,
                "cursoId": course,
                "fechaInscripcion": "2026-01-01T10:00:00Z",
            },
        )
        assert await put(inscribed) == "ack"
        assert await put(inscribed) == "duplicate"
        for e in [
            event("convocatoria.publicada", call, 1, {"programaNombre": "Programa prueba"}),
            event(
                "curso.actualizado",
                course,
                1,
                {
                    "programaId": program,
                    "convocatoriaId": call,
                    "nombre": "Curso prueba",
                    "activo": True,
                    "fechaInicio": "2026-01-01T00:00:00Z",
                    "fechaLimite": "2099-01-01T00:00:00Z",
                },
            ),
            event("actividad.actualizada", activity, 2, {"cursoId": course, "nombre": "Proyecto", "eliminada": False}),
            event("actividad.actualizada", activity, 1, {"cursoId": course, "nombre": "Antiguo", "eliminada": True}),
            event(
                "evidencia.aprobada",
                evidence,
                2,
                {"inscripcionId": enrollment, "actividadId": activity, "version": 1, "observacion": "Validada"},
                "evidence",
            ),
            event(
                "seguimiento.respondido",
                follow,
                2,
                {"inscripcionId": enrollment, "respuesta": "Confirmo", "fechaRespuesta": "2026-02-04T00:00:00Z"},
                "followup",
            ),
            event(
                "seguimiento.registrado",
                follow,
                1,
                {
                    "inscripcionId": enrollment,
                    "tutorId": tutor,
                    "casoId": case,
                    "numeroSeguimiento": "SEG-2026-000123-01",
                    "observaciones": "Nota de seguimiento",
                    "fechaHora": "2026-02-01T00:00:00Z",
                    "tipoContacto": "CORREO",
                    "accion": "=Texto",
                    "resultado": "Contacto",
                    "requiereRespuesta": True,
                    "proximaAccion": "Revisar",
                },
                "followup",
            ),
            event("caso.actualizado", case, 2, {"estado": "CERRADO_RESUELTO"}, "followup"),
            event(
                "avance.actualizado",
                enrollment,
                2,
                {"avance": 100, "aprobado": True, "diasRestantes": 15, "estadoProceso": "COMPLETADO"},
                "followup",
            ),
            event("riesgo.cambiado", enrollment, 3, {"nivel": "BAJO"}, "followup"),
        ]:
            assert await put(e) == "ack"

        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:

            async def get(path, subject, role, **params):
                return await client.get(
                    path, params=params, headers={"Authorization": "Bearer " + auth.token(subject, [role])}
                )

            path = "/reportes/individual/" + user
            for subject, role in [
                (guest, "admin"),
                (coordinator, "coordinador"),
                (tutor, "tutor"),
                (user, "postulante"),
            ]:
                dashboard = await get("/dashboard", subject, role, programaId=program)
                assert dashboard.status_code == 200, dashboard.text
                assert dashboard.json()["totalPostulantes"] == 1
                assert dashboard.json()["actividadesPendientes"] == 0
                assert dashboard.json()["seguimientosSinRespuesta"] == 0
                report = await get(path, subject, role)
                assert report.status_code == 200, report.text
                assert report.headers["content-type"] == "application/pdf"
                assert report.headers["content-disposition"].startswith("attachment;")
                assert report.content.startswith(b"%PDF-")
                if shutil.which("pdftotext"):
                    pdf = tmp_path / "individual.pdf"
                    pdf.write_bytes(report.content)
                    extracted = subprocess.check_output(["pdftotext", str(pdf), "-"]).decode()
                    assert "Ana Reportes" in extracted and "Validada" in extracted
                    assert ("Nota de seguimiento" in extracted) == (role != "postulante")

            for subject, role in [(old, "tutor"), (guest, "coordinador"), (guest, "postulante")]:
                assert (await get("/dashboard", subject, role, programaId=program)).json()["totalPostulantes"] == 0
                assert (await get(path, subject, role)).status_code == 403
            for endpoint, headers in [("matriz", MATRIX), ("trazabilidad", TRACE)]:
                for subject, role, count in [
                    (guest, "admin", 2),
                    (coordinator, "coordinador", 2),
                    (tutor, "tutor", 2),
                    (old, "tutor", 1),
                    (guest, "coordinador", 1),
                ]:
                    result = await get("/reportes/" + endpoint, subject, role, formato="xlsx", programaId=program)
                    assert result.status_code == 200, result.text
                    sheet = load_workbook(BytesIO(result.content)).active
                    assert sheet.max_row == count
                    assert tuple(c.value for c in sheet[1]) == headers
                    if endpoint == "matriz" and count == 2:
                        assert sheet["A2"].value == "Ana Reportes"
                    if endpoint == "trazabilidad" and count == 2:
                        assert sheet["E2"].data_type == "s" and sheet["E2"].value == "=Texto"
                        assert sheet["A2"].value == "SEG-2026-000123-01"
                        assert sheet["I2"].value == "CERRADO_RESUELTO"
                assert (await get("/reportes/" + endpoint, user, "postulante", formato="pdf")).status_code == 403
                pdf_report = await get("/reportes/" + endpoint, tutor, "tutor", formato="pdf", programaId=program)
                assert pdf_report.status_code == 200 and pdf_report.content.startswith(b"%PDF")
            invalid = await get("/reportes/individual/id-invalido", tutor, "tutor")
            assert invalid.status_code == 400 and invalid.headers["content-type"] == "application/problem+json"
    finally:
        app.dependency_overrides.pop(get_verifier, None)
        await engine.dispose()
