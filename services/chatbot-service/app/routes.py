"""Endpoints de contracts/openapi/chatbot-service.yaml. El usuario sale siempre del token."""

import json
import logging
import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Response
from pydantic import BaseModel, Field
from sgm_common.auth import AuthUser, require_roles
from sqlalchemy import text

from . import acciones, intenciones, n8n, orientacion
from .bandeja import consulta_por_programas, exigir_programa, programas_del_usuario
from .busqueda import mejor_faq, normalizar
from .db import engine
from .events import publish
from .problems import BusinessError
from .servicios import ServicioNoDisponible, llamar

log = logging.getLogger(__name__)

HEX_ID = r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
Id = Annotated[str, Path(pattern=HEX_ID)]
Page = Annotated[int, Query(ge=1)]
Size = Annotated[int, Query(ge=1, le=100)]
Categoria = Literal["ADMISION", "CURSOS", "DOCUMENTOS", "PLAZOS", "CUENTA_PLATAFORMA", "OTROS"]
Estado = Literal["PENDIENTE", "RESPONDIDA", "DESCARTADA"]

Usuario = Annotated[AuthUser, Depends(require_roles("admin", "coordinador", "tutor", "postulante"))]
Coordinador = Annotated[AuthUser, Depends(require_roles("coordinador"))]
Admin = Annotated[AuthUser, Depends(require_roles("admin"))]

router = APIRouter()

SIN_RESPUESTA = (
    "Todavía no tengo información suficiente para responder eso. Envié tu pregunta al coordinador; "
    "cuando la responda, la respuesta quedará disponible en las preguntas frecuentes."
)


def ahora() -> datetime:
    return datetime.now(UTC)


def texto_o_nulo(valor) -> str | None:
    return None if valor is None else str(valor)


def iso(valor: datetime | None) -> str | None:
    return valor.isoformat() if valor else None


# ---------- Esquemas ----------


class Pregunta(BaseModel):
    mensaje: str = Field(min_length=1, max_length=1000)
    conversacionId: str | None = Field(default=None, pattern=HEX_ID)
    programaId: str | None = Field(default=None, pattern=HEX_ID)


class CrearFaq(BaseModel):
    categoria: Categoria
    programaId: str | None = Field(default=None, pattern=HEX_ID)
    pregunta: str = Field(min_length=1)
    respuesta: str = Field(min_length=1)
    publicada: bool = False


class ActualizarFaq(BaseModel):
    categoria: Categoria | None = None
    programaId: str | None = Field(default=None, pattern=HEX_ID)
    pregunta: str | None = Field(default=None, min_length=1)
    respuesta: str | None = Field(default=None, min_length=1)
    publicada: bool | None = None


class ResponderPregunta(BaseModel):
    respuesta: str = Field(min_length=1)
    categoria: Categoria


class DescartarPregunta(BaseModel):
    motivo: str | None = None


# ---------- Mapeos ----------

FAQ_COLS = "id, categoria, programa_id, pregunta, respuesta, publicada, origen, creado_por, creado_en, actualizado_en"
PEND_COLS = (
    "id, numero, pregunta, veces_preguntada, programa_id, estado, respuesta, faq_generada_id, "
    "creada_en, respondida_en, respondida_por"
)


def faq_publica(r) -> dict:
    return {
        "id": r.id,
        "categoria": r.categoria,
        "programaId": r.programa_id,
        "pregunta": r.pregunta,
        "respuesta": r.respuesta,
        "actualizadoEn": iso(r.actualizado_en),
    }


def faq_completa(r) -> dict:
    return {
        **faq_publica(r),
        "publicada": r.publicada,
        "origen": r.origen,
        "creadoPor": r.creado_por,
        "creadoEn": iso(r.creado_en),
    }


def pendiente(r) -> dict:
    return {
        "id": r.id,
        "codigo": f"PEND-{r.numero:06d}",
        "pregunta": r.pregunta,
        "vecesPreguntada": r.veces_preguntada,
        "programaId": r.programa_id,
        "estado": r.estado,
        "respuesta": r.respuesta,
        "faqGeneradaId": r.faq_generada_id,
        "creadaEn": iso(r.creada_en),
        "respondidaEn": iso(r.respondida_en),
        "respondidaPor": r.respondida_por,
    }


def pagina(items: list, page: int, size: int, total: int) -> dict:
    return {"items": items, "page": page, "size": size, "total": total}


# ---------- Chat ----------


@router.post("/preguntas", operation_id="preguntarAlBot")
async def preguntar(body: Pregunta, user: Usuario):
    async with engine.begin() as conn:
        if body.conversacionId:
            dueno = await conn.scalar(
                text("SELECT usuario_id FROM conversacion WHERE id = :id"), {"id": body.conversacionId}
            )
            if dueno != user.sub:
                raise BusinessError(404, "CONVERSACION_NO_ENCONTRADA", "No se encontró la conversación.")
            conversacion_id = body.conversacionId
        else:
            conversacion_id = str(uuid.uuid4())
            await conn.execute(
                text("INSERT INTO conversacion (id, usuario_id, resumen) VALUES (:id, :u, :r)"),
                {"id": conversacion_id, "u": user.sub, "r": body.mensaje[:120]},
            )
        await conn.execute(
            text("INSERT INTO mensaje (id, conversacion_id, emisor, contenido) VALUES (:id, :c, 'USUARIO', :t)"),
            {"id": str(uuid.uuid4()), "c": conversacion_id, "t": body.mensaje},
        )
        previos = await conn.execute(
            text(
                "SELECT emisor, contenido, acciones FROM mensaje "
                "WHERE conversacion_id = :c ORDER BY creado_en DESC LIMIT 10"
            ),
            {"c": conversacion_id},
        )
        historial = [
            {"emisor": r.emisor, "contenido": r.contenido, "acciones": r.acciones} for r in reversed(previos.all())
        ]
        filas = await conn.execute(text(f"SELECT {FAQ_COLS} FROM faq WHERE publicada"))
        faqs = [{**r._asdict(), "id": str(r.id), "programa_id": texto_o_nulo(r.programa_id)} for r in filas]

    # Las llamadas a otros servicios van fuera de la transacción.
    respuesta, fuentes, botones, por_confirmar, respondida = await decidir(user, body, faqs, conversacion_id, historial)

    programa = None
    if not respondida:
        if "postulante" in user.roles:
            permitidos = await programas_del_usuario(user, postulaciones=True)
        elif "coordinador" in user.roles:
            permitidos = await programas_del_usuario(user)
        else:
            permitidos = set()
        if body.programaId is not None:
            programa = str(uuid.UUID(body.programaId))
            exigir_programa(programa, permitidos)
        elif len(permitidos) == 1:
            programa = next(iter(permitidos))
        if programa is None:
            respuesta = (
                "¿Me cuentas qué quieres hacer o a qué programa te refieres? "
                "Puedes seleccionar un programa para enviar una consulta a coordinación."
                if permitidos
                else "¿Me cuentas qué quieres hacer? Puedes pedirme, por ejemplo, que te explique SGM, "
                "que busque un programa o que te guíe hasta la pantalla correspondiente."
            )
        botones = botones or acciones.atajos(user)

    async with engine.begin() as conn:
        pendiente_id = None
        if not respondida and programa is not None:
            pendiente_id = await registrar_pendiente(conn, body.mensaje, programa, user)
        if por_confirmar:
            accion_id = str(uuid.uuid4())
            await conn.execute(
                text(
                    "INSERT INTO accion_pendiente (id, usuario_id, conversacion_id, tipo, payload, resumen, expira_en) "
                    "VALUES (:id, :u, :c, :t, CAST(:p AS jsonb), :r, now() + interval '15 minutes')"
                ),
                {
                    "id": accion_id,
                    "u": user.sub,
                    "c": conversacion_id,
                    "t": por_confirmar["tipo"],
                    "p": json.dumps(por_confirmar["payload"]),
                    "r": por_confirmar["resumen"],
                },
            )
            botones = [
                {"tipo": "CONFIRMAR", "etiqueta": "Sí, hazlo", "accionId": accion_id},
                {"tipo": "CANCELAR", "etiqueta": "Cancelar", "accionId": accion_id},
            ]
        mensaje_id = await guardar_bot(conn, conversacion_id, respuesta, fuentes, botones)

    return {
        "conversacionId": conversacion_id,
        "mensajeId": mensaje_id,
        "respuesta": respuesta,
        "fuentes": fuentes,
        "acciones": botones,
        "respondida": respondida,
        "preguntaPendienteId": pendiente_id,
    }


async def guardar_bot(conn, conversacion_id: str, texto_: str, fuentes: list, botones: list) -> str:
    mensaje_id = str(uuid.uuid4())
    await conn.execute(
        text(
            "INSERT INTO mensaje (id, conversacion_id, emisor, contenido, fuentes, acciones) "
            "VALUES (:id, :c, 'BOT', :t, CAST(:f AS jsonb), CAST(:a AS jsonb))"
        ),
        {"id": mensaje_id, "c": conversacion_id, "t": texto_, "f": json.dumps(fuentes), "a": json.dumps(botones)},
    )
    await conn.execute(
        text("UPDATE conversacion SET ultimo_mensaje_en = now() WHERE id = :id"), {"id": conversacion_id}
    )
    return mensaje_id


async def decidir(user: AuthUser, body: Pregunta, faqs: list[dict], conversacion_id: str, historial: list[dict]):
    """Orienta en SGM y ejecuta herramientas según el permiso del usuario."""
    mensaje = orientacion.expandir_seguimiento(body.mensaje, historial)
    texto_n = intenciones.normal(mensaje)
    if intenciones.es_saludo(texto_n):
        try:
            perfil = await llamar(user, "academic", "GET", "/me")
        except ServicioNoDisponible:
            perfil = None
        nombre = ((perfil or {}).get("usuario") or {}).get("nombres") or ""
        saludo = intenciones.saludo(user, nombre.strip())
        return saludo.texto, [], saludo.botones, None, True

    respuesta_previa = orientacion.ultimo_bot(historial).get("contenido", "")
    charla = intenciones.charla(user, texto_n, respuesta_previa)
    if charla:
        return charla.texto, [], charla.botones, None, True

    guia_directa = orientacion.orientar(user, mensaje, texto_n, historial)
    if guia_directa:
        return guia_directa.texto, [], guia_directa.botones, guia_directa.por_confirmar, True
    ficha = await orientacion.catalogo(user, mensaje, body.programaId)
    if ficha:
        return ficha.texto, [], ficha.botones, None, True

    # Las acciones reconocidas por SGM tienen prioridad sobre el texto generativo.
    herramienta = intenciones.herramienta_para(user, texto_n)
    if not herramienta:
        historial_n8n = [{"emisor": m["emisor"], "contenido": m["contenido"]} for m in historial]
        decision = await n8n.consultar(user, mensaje, conversacion_id, historial_n8n)
        if decision and decision.respuesta:
            return decision.respuesta, [{"tipo": "DOCUMENTO", "titulo": "Asistente (n8n)"}], decision.botones, None, True
        if decision and decision.escalar:
            return SIN_RESPUESTA, [], [], None, False
        if decision and decision.herramienta:
            herramienta = acciones.HERRAMIENTAS[decision.herramienta]
    if herramienta:
        try:
            r = await herramienta.ejecutar(user, mensaje)
        except (ServicioNoDisponible, KeyError, TypeError, ValueError) as exc:
            log.warning("Acción %s falló: %r", herramienta.nombre, exc)
            return (
                "No pude consultar esa información en este momento. Intenta de nuevo en unos minutos.",
                [],
                [],
                None,
                True,
            )
        fuentes = [{"tipo": "DOCUMENTO", "titulo": f"Consulta: {herramienta.descripcion}"}]
        return r.texto, fuentes, r.botones, r.por_confirmar, True

    guia = intenciones.guia_para(user, texto_n)
    hallada = mejor_faq(mensaje, faqs, body.programaId)
    if hallada:
        faq = hallada.faq
        fuentes = [{"tipo": "FAQ", "titulo": faq["pregunta"], "fragmento": faq["respuesta"][:200], "faqId": faq["id"]}]
        return faq["respuesta"], fuentes, guia, None, True
    if guia:
        return "Te llevo a la pantalla donde puedes hacerlo.", [], guia, None, True
    return SIN_RESPUESTA, [], [], None, False


@router.post("/acciones/{accionId}/confirmacion", operation_id="confirmarAccion")
async def confirmar_accion(accionId: Id, user: Usuario):
    async with engine.begin() as conn:
        a = (
            await conn.execute(
                text(
                    "UPDATE accion_pendiente SET estado = 'EJECUTANDO' WHERE id = :id AND usuario_id = :u "
                    "AND estado = 'PENDIENTE' AND expira_en > now() RETURNING tipo, payload, conversacion_id"
                ),
                {"id": accionId, "u": user.sub},
            )
        ).first()
    if not a:
        raise BusinessError(409, "ACCION_NO_DISPONIBLE", "La acción ya se ejecutó, se canceló o venció.")
    try:
        texto_ = await acciones.EJECUTORES[a.tipo](user, a.payload)
        estado = "EJECUTADA"
    except ServicioNoDisponible as exc:
        texto_ = f"No pude completar la acción: {exc.detalle or 'el servicio no respondió'}."
        estado = "FALLIDA"
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE accion_pendiente SET estado = :e, resuelta_en = now() WHERE id = :id"),
            {"e": estado, "id": accionId},
        )
        mensaje_id = await guardar_bot(conn, str(a.conversacion_id), texto_, [], [])
    return {"accionId": accionId, "estado": estado, "mensajeId": mensaje_id, "respuesta": texto_}


@router.post("/acciones/{accionId}/cancelacion", operation_id="cancelarAccion")
async def cancelar_accion(accionId: Id, user: Usuario):
    async with engine.begin() as conn:
        a = (
            await conn.execute(
                text(
                    "UPDATE accion_pendiente SET estado = 'CANCELADA', resuelta_en = now() WHERE id = :id "
                    "AND usuario_id = :u AND estado = 'PENDIENTE' RETURNING conversacion_id"
                ),
                {"id": accionId, "u": user.sub},
            )
        ).first()
        if not a:
            raise BusinessError(409, "ACCION_NO_DISPONIBLE", "La acción ya se ejecutó, se canceló o venció.")
        texto_ = "Entendido, no hice nada."
        mensaje_id = await guardar_bot(conn, str(a.conversacion_id), texto_, [], [])
    return {"accionId": accionId, "estado": "CANCELADA", "mensajeId": mensaje_id, "respuesta": texto_}


async def registrar_pendiente(conn, pregunta: str, programa_id: str | None, user: AuthUser) -> str:
    """Agrupa preguntas idénticas (normalizadas) que siguen pendientes."""
    normalizada = normalizar(pregunta)
    existente = await conn.scalar(
        text(
            "UPDATE pregunta_pendiente SET veces_preguntada = veces_preguntada + 1 "
            "WHERE normalizada = :n AND programa_id = CAST(:prog AS uuid) AND estado = 'PENDIENTE' RETURNING id"
        ),
        {"n": normalizada, "prog": programa_id},
    )
    if existente:
        return str(existente)
    nuevo = str(uuid.uuid4())
    await conn.execute(
        text(
            "INSERT INTO pregunta_pendiente (id, pregunta, normalizada, programa_id, usuario_id) "
            "VALUES (:id, :p, :n, :prog, :u)"
        ),
        {"id": nuevo, "p": pregunta, "n": normalizada, "prog": programa_id, "u": user.sub},
    )
    await publish(
        conn,
        "pregunta.pendiente.creada.v1",
        nuevo,
        1,
        {"preguntaId": nuevo, "usuarioId": user.sub, "programaId": programa_id, "pregunta": pregunta},
        user.sub,
        list(user.roles),
    )
    return nuevo


@router.get("/conversaciones", operation_id="listarMisConversaciones")
async def conversaciones(user: Usuario, page: Page = 1, size: Size = 20):
    async with engine.connect() as conn:
        total = await conn.scalar(text("SELECT count(*) FROM conversacion WHERE usuario_id = :u"), {"u": user.sub})
        filas = await conn.execute(
            text(
                "SELECT id, iniciada_en, ultimo_mensaje_en, resumen FROM conversacion WHERE usuario_id = :u "
                "ORDER BY ultimo_mensaje_en DESC LIMIT :l OFFSET :o"
            ),
            {"u": user.sub, "l": size, "o": (page - 1) * size},
        )
        items = [
            {
                "id": r.id,
                "iniciadaEn": iso(r.iniciada_en),
                "ultimoMensajeEn": iso(r.ultimo_mensaje_en),
                "resumen": r.resumen,
            }
            for r in filas
        ]
    return pagina(items, page, size, total)


@router.get("/conversaciones/{conversacionId}/mensajes", operation_id="listarMensajes")
async def mensajes(conversacionId: Id, user: Usuario, page: Page = 1, size: Size = 100):
    async with engine.connect() as conn:
        dueno = await conn.scalar(text("SELECT usuario_id FROM conversacion WHERE id = :id"), {"id": conversacionId})
        if dueno != user.sub:
            raise BusinessError(404, "CONVERSACION_NO_ENCONTRADA", "No se encontró la conversación.")
        total = await conn.scalar(
            text("SELECT count(*) FROM mensaje WHERE conversacion_id = :c"), {"c": conversacionId}
        )
        filas = await conn.execute(
            text(
                "SELECT id, conversacion_id, emisor, contenido, fuentes, acciones, creado_en FROM mensaje "
                "WHERE conversacion_id = :c ORDER BY creado_en, emisor DESC LIMIT :l OFFSET :o"
            ),
            {"c": conversacionId, "l": size, "o": (page - 1) * size},
        )
        items = [
            {
                "id": r.id,
                "conversacionId": r.conversacion_id,
                "emisor": r.emisor,
                "contenido": r.contenido,
                "fuentes": r.fuentes,
                "acciones": r.acciones,
                "creadoEn": iso(r.creado_en),
            }
            for r in filas
        ]
    return pagina(items, page, size, total)


# ---------- FAQ pública ----------


@router.get("/faq", operation_id="listarFaqPublica")
async def faq_lista(categoria: Categoria | None = None, page: Page = 1, size: Size = 50):
    filtro = "publicada" + (" AND categoria = :cat" if categoria else "")
    async with engine.connect() as conn:
        total = await conn.scalar(text(f"SELECT count(*) FROM faq WHERE {filtro}"), {"cat": categoria})
        filas = await conn.execute(
            text(f"SELECT {FAQ_COLS} FROM faq WHERE {filtro} ORDER BY categoria, pregunta LIMIT :l OFFSET :o"),
            {"cat": categoria, "l": size, "o": (page - 1) * size},
        )
        return pagina([faq_publica(r) for r in filas], page, size, total)


@router.get("/faq/{faqId}", operation_id="obtenerFaqPublica")
async def faq_una(faqId: Id):
    async with engine.connect() as conn:
        r = (
            await conn.execute(text(f"SELECT {FAQ_COLS} FROM faq WHERE id = :id AND publicada"), {"id": faqId})
        ).first()
    if not r:
        raise BusinessError(404, "FAQ_NO_ENCONTRADA", "No se encontró la pregunta frecuente.")
    return faq_publica(r)


# ---------- Gestión de FAQ (coordinador) ----------


@router.get("/gestion/faq", operation_id="listarFaqGestion")
async def gestion_lista(
    _: Coordinador,
    categoria: Categoria | None = None,
    publicada: bool | None = None,
    programaId: Annotated[str | None, Query(pattern=HEX_ID)] = None,
    q: str | None = None,
    page: Page = 1,
    size: Size = 20,
):
    condiciones, params = ["TRUE"], {}
    if categoria:
        condiciones.append("categoria = :cat")
        params["cat"] = categoria
    if publicada is not None:
        condiciones.append("publicada = :pub")
        params["pub"] = publicada
    if programaId:
        condiciones.append("programa_id = :prog")
        params["prog"] = programaId
    if q:
        condiciones.append("(pregunta ILIKE :q OR respuesta ILIKE :q)")
        params["q"] = f"%{q}%"
    where = " AND ".join(condiciones)
    async with engine.connect() as conn:
        total = await conn.scalar(text(f"SELECT count(*) FROM faq WHERE {where}"), params)
        filas = await conn.execute(
            text(f"SELECT {FAQ_COLS} FROM faq WHERE {where} ORDER BY actualizado_en DESC LIMIT :l OFFSET :o"),
            {**params, "l": size, "o": (page - 1) * size},
        )
        return pagina([faq_completa(r) for r in filas], page, size, total)


@router.post("/gestion/faq", operation_id="crearFaq", status_code=201)
async def gestion_crear(body: CrearFaq, user: Coordinador):
    nuevo = str(uuid.uuid4())
    async with engine.begin() as conn:
        r = (
            await conn.execute(
                text(
                    "INSERT INTO faq (id, categoria, programa_id, pregunta, respuesta, publicada, origen, creado_por) "
                    f"VALUES (:id, :c, :p, :pr, :r, :pub, 'MANUAL', :u) RETURNING {FAQ_COLS}"
                ),
                {
                    "id": nuevo,
                    "c": body.categoria,
                    "p": body.programaId,
                    "pr": body.pregunta,
                    "r": body.respuesta,
                    "pub": body.publicada,
                    "u": user.sub,
                },
            )
        ).first()
    return faq_completa(r)


@router.put("/gestion/faq/{faqId}", operation_id="actualizarFaq")
async def gestion_actualizar(faqId: Id, body: ActualizarFaq, _: Coordinador):
    cambios = body.model_dump(exclude_unset=True)
    columnas = {
        "categoria": "categoria",
        "programaId": "programa_id",
        "pregunta": "pregunta",
        "respuesta": "respuesta",
        "publicada": "publicada",
    }
    sets = [f"{columnas[k]} = :{k}" for k in cambios] + ["actualizado_en = now()"]
    async with engine.begin() as conn:
        r = (
            await conn.execute(
                text(f"UPDATE faq SET {', '.join(sets)} WHERE id = :id RETURNING {FAQ_COLS}"),
                {**cambios, "id": faqId},
            )
        ).first()
    if not r:
        raise BusinessError(404, "FAQ_NO_ENCONTRADA", "No se encontró la pregunta frecuente.")
    return faq_completa(r)


@router.delete("/gestion/faq/{faqId}", operation_id="eliminarFaq", status_code=204)
async def gestion_eliminar(faqId: Id, _: Coordinador):
    async with engine.begin() as conn:
        borradas = (await conn.execute(text("DELETE FROM faq WHERE id = :id"), {"id": faqId})).rowcount
    if not borradas:
        raise BusinessError(404, "FAQ_NO_ENCONTRADA", "No se encontró la pregunta frecuente.")
    return Response(status_code=204)


# ---------- Bandeja del coordinador ----------


@router.get("/bandeja/preguntas", operation_id="listarPreguntasPendientes")
async def bandeja(
    user: Coordinador,
    estado: Estado | None = "PENDIENTE",
    programaId: Annotated[str | None, Query(pattern=HEX_ID)] = None,
    page: Page = 1,
    size: Size = 20,
):
    programas = await programas_del_usuario(user)
    if programaId:
        programaId = str(uuid.UUID(programaId))
        exigir_programa(programaId, programas)
        programas = {programaId}
    if not programas:
        return pagina([], page, size, 0)
    condiciones, params = ["programa_id IN :programas"], {"programas": sorted(programas)}
    if estado:
        condiciones.append("estado = :e")
        params["e"] = estado
    where = " AND ".join(condiciones)
    async with engine.connect() as conn:
        total = await conn.scalar(
            consulta_por_programas(f"SELECT count(*) FROM pregunta_pendiente WHERE {where}"), params
        )
        filas = await conn.execute(
            consulta_por_programas(
                f"SELECT {PEND_COLS} FROM pregunta_pendiente WHERE {where} "
                "ORDER BY veces_preguntada DESC, creada_en LIMIT :l OFFSET :o"
            ),
            {**params, "l": size, "o": (page - 1) * size},
        )
        return pagina([pendiente(r) for r in filas], page, size, total)


async def cargar_pendiente(conn, pregunta_id: str, bloquear: bool = False):
    sql = f"SELECT {PEND_COLS} FROM pregunta_pendiente WHERE id = :id" + (" FOR UPDATE" if bloquear else "")
    r = (await conn.execute(text(sql), {"id": pregunta_id})).first()
    if not r:
        raise BusinessError(404, "PREGUNTA_NO_ENCONTRADA", "No se encontró la pregunta.")
    return r


@router.get("/bandeja/preguntas/{preguntaId}", operation_id="obtenerPreguntaPendiente")
async def bandeja_una(preguntaId: Id, user: Coordinador):
    programas = await programas_del_usuario(user)
    async with engine.connect() as conn:
        p = await cargar_pendiente(conn, preguntaId)
        exigir_programa(texto_o_nulo(p.programa_id), programas)
        return pendiente(p)


@router.post("/bandeja/preguntas/{preguntaId}/respuesta", operation_id="responderPreguntaPendiente")
async def bandeja_responder(preguntaId: Id, body: ResponderPregunta, user: Coordinador):
    programas = await programas_del_usuario(user)
    async with engine.begin() as conn:
        p = await cargar_pendiente(conn, preguntaId, bloquear=True)
        exigir_programa(texto_o_nulo(p.programa_id), programas)
        if p.estado != "PENDIENTE":
            raise BusinessError(409, "PREGUNTA_YA_RESUELTA", "La pregunta ya fue respondida o descartada.")
        faq_id = str(uuid.uuid4())
        await conn.execute(
            text(
                "INSERT INTO faq (id, categoria, programa_id, pregunta, respuesta, publicada, origen, creado_por) "
                "VALUES (:id, :c, :p, :pr, :r, TRUE, 'BANDEJA', :u)"
            ),
            {
                "id": faq_id,
                "c": body.categoria,
                "p": p.programa_id,
                "pr": p.pregunta,
                "r": body.respuesta,
                "u": user.sub,
            },
        )
        r = (
            await conn.execute(
                text(
                    "UPDATE pregunta_pendiente SET estado = 'RESPONDIDA', respuesta = :r, faq_generada_id = :f, "
                    f"respondida_en = now(), respondida_por = :u WHERE id = :id RETURNING {PEND_COLS}"
                ),
                {"r": body.respuesta, "f": faq_id, "u": user.sub, "id": preguntaId},
            )
        ).first()
        await publish(
            conn,
            "faq.aprobada.v1",
            faq_id,
            1,
            {
                "faqId": faq_id,
                "pregunta": p.pregunta,
                "respuesta": body.respuesta,
                "programaId": texto_o_nulo(p.programa_id),
                "aprobadaPor": user.sub,
                "preguntaPendienteId": preguntaId,
            },
            user.sub,
            list(user.roles),
        )
    return pendiente(r)


@router.post("/bandeja/preguntas/{preguntaId}/descarte", operation_id="descartarPreguntaPendiente")
async def bandeja_descartar(preguntaId: Id, body: DescartarPregunta, user: Coordinador):
    programas = await programas_del_usuario(user)
    async with engine.begin() as conn:
        p = await cargar_pendiente(conn, preguntaId, bloquear=True)
        exigir_programa(texto_o_nulo(p.programa_id), programas)
        if p.estado != "PENDIENTE":
            raise BusinessError(409, "PREGUNTA_YA_RESUELTA", "La pregunta ya fue respondida o descartada.")
        r = (
            await conn.execute(
                text(
                    "UPDATE pregunta_pendiente SET estado = 'DESCARTADA', motivo_descarte = :m, "
                    f"respondida_en = now(), respondida_por = :u WHERE id = :id RETURNING {PEND_COLS}"
                ),
                {"m": body.motivo, "u": user.sub, "id": preguntaId},
            )
        ).first()
    return pendiente(r)


# ---------- Conocimiento ----------


@router.post("/conocimiento/reindexacion", operation_id="reindexarConocimiento", status_code=202)
async def reindexar(_: Admin):
    # La búsqueda por palabras clave no usa índice: no hay nada que recalcular todavía.
    return {"tareaId": str(uuid.uuid4()), "estado": "EN_COLA", "solicitadaEn": ahora().isoformat()}
