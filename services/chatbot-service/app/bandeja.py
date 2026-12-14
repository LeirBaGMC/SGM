from sgm_common.auth import AuthUser
from sqlalchemy import UUID, bindparam, text

from .db import engine
from .problems import BusinessError
from .servicios import ServicioNoDisponible, llamar


async def programas_del_usuario(user: AuthUser, *, postulaciones: bool = False) -> set[str]:
    ruta = "/me/postulaciones" if postulaciones else "/programas"
    ids = set()
    page = 1
    while True:
        try:
            resultado = await llamar(user, "academic", "GET", ruta, {"page": page, "size": 100})
        except ServicioNoDisponible as exc:
            raise BusinessError(503, "PROGRAMAS_NO_VERIFICABLES", "No se pudo verificar el acceso al programa.") from exc
        items = resultado["items"]
        if postulaciones:
            ids.update(str(item["programaId"]) for item in items)
        else:
            ids.update(
                str(item["id"])
                for item in items
                if any(str(c["id"]) == user.sub for c in item["coordinadores"])
            )
        if not items or page * 100 >= resultado["total"]:
            return ids
        page += 1


def exigir_programa(programa_id: str | None, permitidos: set[str]) -> None:
    if programa_id not in permitidos:
        raise BusinessError(403, "PROGRAMA_NO_ASIGNADO", "Solo puedes gestionar consultas de tus programas.")


def consulta_por_programas(sql: str):
    return text(sql).bindparams(bindparam("programas", expanding=True, type_=UUID(as_uuid=False)))


async def contar_pendientes(user: AuthUser) -> int:
    programas = await programas_del_usuario(user)
    if not programas:
        return 0
    async with engine.connect() as conn:
        consulta = consulta_por_programas(
            "SELECT count(*) FROM pregunta_pendiente WHERE estado = 'PENDIENTE' AND programa_id IN :programas"
        )
        return await conn.scalar(consulta, {"programas": sorted(programas)}) or 0
