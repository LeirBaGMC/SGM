from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Response
from sgm_common.auth import AuthUser, current_user, require_roles
from starlette.concurrency import run_in_threadpool

from . import exports
from .db import engine
from .domain import Filters, Snapshot
from .parameters import parameters
from .problems import BusinessError

HEX_ID = r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
FilterId = Annotated[str | None, Query(pattern=HEX_ID)]
User = Annotated[AuthUser, Depends(current_user)]
ReportUser = Annotated[AuthUser, Depends(require_roles("admin", "coordinador", "tutor"))]
Format = Literal["pdf", "xlsx"]
router = APIRouter()
MEDIA = {"pdf": "application/pdf", "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
FILES = {
    200: {
        "content": {kind: {} for kind in MEDIA.values()},
        "headers": {"Content-Disposition": {"schema": {"type": "string"}}},
    }
}


def filters(
    programaId: FilterId = None,
    convocatoriaId: FilterId = None,
    cursoId: FilterId = None,
    desde: datetime | None = None,
    hasta: datetime | None = None,
) -> Filters:
    if any(value is not None and value.utcoffset() is None for value in (desde, hasta)):
        raise BusinessError(400, "PETICION_INVALIDA", "Las fechas deben incluir zona horaria.")
    if desde is not None and hasta is not None and desde > hasta:
        raise BusinessError(400, "PETICION_INVALIDA", "El inicio del periodo debe ser anterior al fin.")
    return Filters(programaId, convocatoriaId, cursoId, desde, hasta)


def catalog_filters(programaId: FilterId = None, convocatoriaId: FilterId = None, cursoId: FilterId = None) -> Filters:
    return Filters(programaId, convocatoriaId, cursoId)


async def snapshot() -> Snapshot:
    async with engine.connect() as conn:
        return await Snapshot.load(conn)


def file(data: bytes, name: str, fmt: Format) -> Response:
    return Response(
        data,
        media_type=MEDIA[fmt],
        headers={
            "Content-Disposition": f'attachment; filename="{name}.{fmt}"',
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/dashboard", operation_id="obtenerDashboard")
async def dashboard(user: User, query: Annotated[Filters, Depends(filters)], response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    data = await snapshot()
    return data.dashboard(user, query, datetime.now(UTC), await parameters.unanswered_hours())


@router.get(
    "/reportes/individual/{postulanteId}",
    operation_id="reporteIndividual",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "headers": FILES[200]["headers"]}},
)
async def individual(
    postulanteId: Annotated[str, Path(pattern=HEX_ID)],
    user: User,
    inscripcionId: FilterId = None,
):
    data = await snapshot()
    if not {"admin", "tutor", "coordinador"}.intersection(user.roles) and user.sub != postulanteId:
        raise BusinessError(403, "ACCESO_DENEGADO", "El reporte pertenece a otro postulante.")
    candidates = [
        data.enrollment(key, row)
        for key, row in data.rows("enrollment").items()
        if row["postulanteId"] == postulanteId and (inscripcionId is None or key == inscripcionId)
    ]
    rows = [row for row in candidates if data.can_read(user, row)]
    if candidates and not rows:
        raise BusinessError(403, "ACCESO_DENEGADO", "No tienes acceso a estas inscripciones.")
    if not rows and (inscripcionId is not None or not data.contact(postulanteId)):
        raise BusinessError(404, "NO_ENCONTRADO", "No se encontró el postulante o la inscripción.")
    if not rows and "admin" not in user.roles and not ("postulante" in user.roles and user.sub == postulanteId):
        raise BusinessError(403, "ACCESO_DENEGADO", "No tienes acceso a este postulante.")
    staff_enrollments = {row["inscripcionId"] for row in rows if data.can_read(user, row, personal=False)}
    content = await run_in_threadpool(exports.individual, data, postulanteId, rows, staff_enrollments)
    return file(content, "reporte-individual", "pdf")


@router.get("/reportes/matriz", operation_id="reporteMatriz", response_class=Response, responses=FILES)
async def matrix(formato: Format, user: ReportUser, query: Annotated[Filters, Depends(catalog_filters)]):
    data = await snapshot()
    rows = exports.matrix(data, data.scoped(user, query, personal=False))
    render = exports.excel if formato == "xlsx" else exports.pdf_table
    return file(await run_in_threadpool(render, "Matriz de seguimiento", exports.MATRIX, rows), "matriz", formato)


@router.get("/reportes/trazabilidad", operation_id="reporteTrazabilidad", response_class=Response, responses=FILES)
async def trace(formato: Format, user: ReportUser, query: Annotated[Filters, Depends(filters)]):
    data = await snapshot()
    rows = exports.trace(data, data.scoped(user, query, personal=False), query)
    render = exports.excel if formato == "xlsx" else exports.pdf_table
    return file(await run_in_threadpool(render, "Trazabilidad", exports.TRACE, rows), "trazabilidad", formato)
