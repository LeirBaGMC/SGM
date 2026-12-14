"""Herramientas (acciones) que el asistente puede ejecutar por el usuario.

Cada herramienta declara roles, si cambia datos (y por tanto pide confirmación) y una descripción. Hoy las elige
intenciones.py con reglas; cuando haya un LLM (Bedrock), el mismo registro se ofrece como "tools" al modelo.
"""

import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from zoneinfo import ZoneInfo

from sgm_common.auth import AuthUser

from .servicios import ServicioNoDisponible, llamar

ZONA_ECUADOR = ZoneInfo("America/Guayaquil")

TIPOS_DOCUMENTO = {
    "CEDULA_PASAPORTE": "Cédula o pasaporte",
    "TITULO_GRADO": "Título de grado",
    "RECORD_ACADEMICO": "Récord académico",
    "HOJA_VIDA": "Hoja de vida",
    "CERTIFICADO_IDIOMA": "Certificado de idioma",
    "CARTA_MOTIVACION": "Carta de motivación",
    "CARTA_RECOMENDACION": "Carta de recomendación",
    "CERTIFICADO_CURSO": "Certificado de curso",
}
ESTADO_PROCESO = {
    "POR_INICIAR": "por iniciar",
    "EN_CURSO": "en curso",
    "COMPLETADO": "completado",
    "SIN_ACTIVIDADES": "sin actividades",
    "VENCIDO": "con el plazo vencido",
}


# ---------- Botones que acompañan a la respuesta ----------


def pregunta(etiqueta: str, mensaje: str | None = None) -> dict:
    """Botón que envía un mensaje al asistente."""
    return {"tipo": "PREGUNTA", "etiqueta": etiqueta, "mensaje": mensaje or etiqueta}


def enlace(etiqueta: str, ruta: str) -> dict:
    """Botón que lleva a una pantalla de la aplicación."""
    return {"tipo": "ENLACE", "etiqueta": etiqueta, "ruta": ruta}


@dataclass
class Resultado:
    texto: str
    botones: list[dict] = field(default_factory=list)
    # Acción que cambia datos y espera confirmación: {"tipo": ..., "payload": {...}, "resumen": ...}
    por_confirmar: dict | None = None


@dataclass
class Herramienta:
    nombre: str
    descripcion: str
    roles: tuple[str, ...]
    ejecutar: Callable[[AuthUser, str], Awaitable[Resultado]]
    cambia_datos: bool = False


# ---------- Utilidades ----------


def fecha(iso: str | None) -> str:
    if not iso:
        return "sin fecha"
    try:
        valor = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        if valor.tzinfo is not None:
            valor = valor.astimezone(ZONA_ECUADOR)
        return valor.strftime("%d/%m/%Y")
    except ValueError:
        return iso


def pct(valor) -> str:
    try:
        redondeado = Decimal(str(valor)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        return f"{redondeado} %"
    except (InvalidOperation, TypeError, ValueError):
        return "—"


async def mis_avances(user: AuthUser) -> list[dict]:
    datos = await llamar(user, "followup", "GET", "/me/avances", {"size": 20})
    return (datos or {}).get("items", [])


# ---------- Postulante ----------


async def consultar_avance(user: AuthUser, _: str) -> Resultado:
    avances = await mis_avances(user)
    if not avances:
        return Resultado(
            "Todavía no tienes una inscripción activa en un curso preparatorio.",
            [enlace("Ir a Inscripción", "/postulante/inscripcion")],
        )
    lineas = []
    for a in avances:
        nombre = a.get("cursoNombre") or a.get("programaNombre") or "Tu curso"
        lineas.append(
            f"• {nombre}: llevas {pct(a.get('avance'))} (lo esperado a hoy es {pct(a.get('avanceEsperado'))}), "
            f"estado {ESTADO_PROCESO.get(a.get('estadoProceso'), a.get('estadoProceso', ''))}."
        )
        pendientes = a.get("actividadesPendientes")
        if pendientes:
            oblig = a.get("obligatoriasPendientes") or 0
            if pendientes == 1:
                tipo = "actividad obligatoria" if oblig else "actividad opcional"
                lineas.append(f"  Te falta 1 {tipo}.")
            else:
                obligatorias = "obligatoria" if oblig == 1 else "obligatorias"
                lineas.append(f"  Te faltan {pendientes} actividades ({oblig} {obligatorias}).")
        if a.get("diasRestantes") is not None and a.get("estadoProceso") != "COMPLETADO":
            dias = a["diasRestantes"]
            plazo = "Queda 1 día" if dias == 1 else f"Quedan {dias} días"
            lineas.append(f"  {plazo}; fecha límite {fecha(a.get('fechaLimiteEfectiva'))}.")
        if (a.get("brecha") or 0) > 10:
            lineas.append("  Vas por detrás de lo esperado: te conviene entregar tus actividades pendientes pronto.")
    return Resultado(
        "Este es tu avance:\n" + "\n".join(lineas),
        [enlace("Ver Mi avance", "/postulante/avance"), pregunta("¿Cómo van mis evidencias?")],
    )


async def estado_documentos(user: AuthUser, _: str) -> Resultado:
    datos = await llamar(user, "evidence", "GET", "/documentos", {"size": 100})
    cargados = {d.get("tipo") for d in (datos or {}).get("items", [])}
    tengo = [n for t, n in TIPOS_DOCUMENTO.items() if t in cargados]
    faltan = [n for t, n in TIPOS_DOCUMENTO.items() if t not in cargados]
    partes = []
    partes.append("Documentos cargados: " + (", ".join(tengo) if tengo else "ninguno todavía") + ".")
    if faltan:
        partes.append("Aún no has subido: " + ", ".join(faltan) + ".")
        partes.append("Revisa en la convocatoria cuáles son obligatorios para tu programa.")
    return Resultado("\n".join(partes), [enlace("Ir a Mis documentos", "/postulante/documentos")])


async def estado_evidencias(user: AuthUser, _: str) -> Resultado:
    avances = await mis_avances(user)
    if not avances:
        return Resultado(
            "No tienes una inscripción activa, así que todavía no hay evidencias que revisar.",
            [enlace("Ir a Inscripción", "/postulante/inscripcion")],
        )
    conteo = {"EN_REVISION": 0, "APROBADA": 0, "RECHAZADA": 0, "PENDIENTE": 0}
    rechazadas = []
    for a in avances:
        datos = await llamar(user, "evidence", "GET", f"/inscripciones/{a['inscripcionId']}/evidencias", {"size": 100})
        # Solo cuenta la última versión de cada actividad.
        ultimas: dict[str, dict] = {}
        for e in (datos or {}).get("items", []):
            clave = e.get("actividadId") or e.get("id")
            previa = ultimas.get(clave)
            if previa is None or e.get("version", 0) > previa.get("version", 0):
                ultimas[clave] = e
        for e in ultimas.values():
            conteo[e.get("estado", "PENDIENTE")] = conteo.get(e.get("estado", "PENDIENTE"), 0) + 1
            if e.get("estado") == "RECHAZADA":
                rechazadas.append(e)
    total = sum(conteo.values())
    if not total:
        texto = "Aún no has entregado evidencias. Puedes cargarlas desde Mis actividades."
    else:
        texto = (
            f"Tienes {total} evidencias entregadas: {conteo['APROBADA']} aprobadas, "
            f"{conteo['EN_REVISION']} en revisión y {conteo['RECHAZADA']} rechazadas."
        )
        for e in rechazadas[:5]:
            nombre = e.get("archivo", {}).get("nombreOriginal", "evidencia")
            texto += f"\n• Rechazada «{nombre}»: {e.get('observacion') or 'sin observación'}"
        if rechazadas:
            texto += "\nCorrige y vuelve a cargar esas evidencias en Mis actividades."
    return Resultado(texto, [enlace("Ir a Mis actividades", "/postulante/actividades")])


async def seguimientos_pendientes(user: AuthUser) -> list[dict]:
    datos = await llamar(user, "followup", "GET", "/me/seguimientos", {"pendientesDeRespuesta": "true", "size": 20})
    return (datos or {}).get("items", [])


async def responder_tutor(user: AuthUser, mensaje: str) -> Resultado:
    pendientes = await seguimientos_pendientes(user)
    if not pendientes:
        return Resultado("No tienes mensajes de tu tutor esperando respuesta. ¡Estás al día!")
    s = sorted(pendientes, key=lambda x: x.get("fechaHora") or "")[0]
    texto_tutor = s.get("accionRealizada", "")
    respuesta = extraer_respuesta(mensaje)
    if not respuesta:
        extra = f" (y {len(pendientes) - 1} más)" if len(pendientes) > 1 else ""
        return Resultado(
            f"Tu tutor te escribió el {fecha(s.get('fechaHora'))}{extra}:\n«{texto_tutor}»\n\n"
            "Para responder desde aquí escribe: responder al tutor: y tu mensaje.\n"
            "Por ejemplo: responder al tutor: ya subí la evidencia pendiente.",
            [enlace("Ver en Mi avance", "/postulante/avance")],
        )
    return Resultado(
        f"Voy a enviar esta respuesta a tu tutor, sobre «{texto_tutor[:120]}»:\n«{respuesta}»\n\n¿La envío?",
        por_confirmar={
            "tipo": "RESPONDER_TUTOR",
            "payload": {"seguimientoId": s["id"], "respuesta": respuesta},
            "resumen": f"Responder al tutor: {respuesta[:80]}",
        },
    )


SOLICITUD_RESPUESTA_TUTOR = re.compile(
    r"^\s*(?:(?:hola|por favor)[,\s]+)*"
    r"(?:responde(?:r|le)?|cont[eé]sta(?:r|le)?|dile|av[ií]sale|env[ií]ale(?: (?:un|el) mensaje)?)"
    r"\s+(?:a mi tutor|al tutor)\s*(?P<separador>:|\bque\b)\s*(?P<respuesta>.+)$",
    re.IGNORECASE | re.DOTALL,
)


def extraer_respuesta(mensaje: str) -> str:
    solicitud = SOLICITUD_RESPUESTA_TUTOR.fullmatch(mensaje)
    if solicitud is None:
        return ""
    respuesta = solicitud["respuesta"].strip()
    if solicitud["separador"].lower() == "que":
        return respuesta[:1].upper() + respuesta[1:]
    return respuesta


async def ejecutar_responder_tutor(user: AuthUser, payload: dict) -> str:
    await llamar(
        user,
        "followup",
        "POST",
        f"/seguimientos/{payload['seguimientoId']}/respuesta",
        json={"respuesta": payload["respuesta"]},
    )
    return "Listo, tu respuesta fue enviada al tutor."


# ---------- Tutor ----------


async def resumen_tutor(user: AuthUser, _: str) -> Resultado:
    partes, botones = [], []
    evid = await llamar(user, "evidence", "GET", "/tutor/evidencias-por-revisar", {"size": 100})
    items = (evid or {}).get("items", [])
    if items:
        antiguas = sorted(items, key=lambda e: -(e.get("diasEsperando") or 0))[:3]
        partes.append(f"Tienes {len(items)} evidencias por revisar. Las que más esperan:")
        for e in antiguas:
            partes.append(
                f"• {e.get('postulanteNombre') or 'Postulante'} – {e.get('actividadNombre') or 'actividad'} "
                f"({e.get('diasEsperando') or 0} días esperando)"
            )
        botones.append(enlace("Revisar evidencias", "/tutor/evidencias"))
    else:
        partes.append("No tienes evidencias por revisar.")
    post = await llamar(user, "followup", "GET", "/tutor/postulantes", {"size": 100})
    postulantes = (post or {}).get("items", [])
    riesgo = [p for p in postulantes if p.get("riesgo") in ("ALTO", "MEDIO")]
    if riesgo:
        altos = sum(1 for p in riesgo if p.get("riesgo") == "ALTO")
        partes.append(f"\nDe tus {len(postulantes)} postulantes, {len(riesgo)} están en riesgo ({altos} alto):")
        for p in sorted(riesgo, key=lambda p: p.get("riesgo") != "ALTO")[:5]:
            partes.append(f"• {p.get('postulanteNombre') or 'Postulante'}: riesgo {p.get('riesgo', '').lower()}")
        botones.append(enlace("Ver mis postulantes", "/tutor/postulantes"))
    elif postulantes:
        partes.append(f"\nNinguno de tus {len(postulantes)} postulantes está en riesgo.")
    return Resultado("\n".join(partes), botones)


# ---------- Coordinador ----------


async def resumen_coordinador(user: AuthUser, _: str) -> Resultado:
    from .bandeja import contar_pendientes  # evita import circular

    partes, botones = [], []
    pendientes = await contar_pendientes(user)
    partes.append(
        f"Tienes {pendientes} consultas escaladas del asistente por responder."
        if pendientes
        else "No hay consultas escaladas pendientes."
    )
    if pendientes:
        botones.append(enlace("Responder consultas", "/coordinador/consultas"))
    try:
        d = await llamar(user, "reports", "GET", "/dashboard")
        riesgo = (d or {}).get("postulantesEnRiesgo", {})
        partes.append(
            f"En tus programas hay {d.get('totalPostulantes', 0)} postulantes: "
            f"{riesgo.get('alto', 0)} en riesgo alto y {riesgo.get('medio', 0)} en riesgo medio. "
            f"Cumplimiento general {pct(d.get('porcentajeCumplimiento'))}; "
            f"{d.get('seguimientosSinRespuesta', 0)} seguimientos sin respuesta."
        )
        botones.append(enlace("Abrir Dashboard", "/dashboard"))
    except ServicioNoDisponible:
        partes.append("No pude consultar el dashboard en este momento.")
    return Resultado("\n".join(partes), botones)


async def resumen_admin(user: AuthUser, _: str) -> Resultado:
    datos = await llamar(user, "reports", "GET", "/dashboard")
    riesgo = datos["postulantesEnRiesgo"]
    return Resultado(
        f"En SGM hay {datos['totalPostulantes']} postulantes. "
        f"{riesgo['alto']} están en riesgo alto y {riesgo['medio']} en riesgo medio. "
        f"El cumplimiento general es {pct(datos['porcentajeCumplimiento'])}. "
        f"Hay {datos['seguimientosSinRespuesta']} seguimientos sin respuesta.",
        [enlace("Abrir Dashboard", "/dashboard"), enlace("Ver Reportes", "/reportes")],
    )


async def ejecutar_crear_programa(user: AuthUser, payload: dict) -> str:
    programa = await llamar(user, "academic", "POST", "/programas", json={"nombre": payload["nombre"]})
    return f"Listo, creé el programa «{programa['nombre']}»."


# ---------- Registro ----------

HERRAMIENTAS: dict[str, Herramienta] = {
    h.nombre: h
    for h in [
        Herramienta("consultar_avance", "Avance del postulante en su curso", ("postulante",), consultar_avance),
        Herramienta(
            "estado_documentos", "Documentos personales cargados y faltantes", ("postulante",), estado_documentos
        ),
        Herramienta("estado_evidencias", "Estado de las evidencias entregadas", ("postulante",), estado_evidencias),
        Herramienta(
            "responder_tutor", "Responder un seguimiento del tutor", ("postulante",), responder_tutor, cambia_datos=True
        ),
        Herramienta("resumen_tutor", "Evidencias por revisar y postulantes en riesgo", ("tutor",), resumen_tutor),
        Herramienta(
            "resumen_coordinador",
            "Consultas escaladas y riesgo de sus programas",
            ("coordinador",),
            resumen_coordinador,
        ),
        Herramienta("resumen_admin", "Resumen global del dashboard", ("admin",), resumen_admin),
    ]
}

# Ejecutores de acciones confirmadas, por tipo.
EJECUTORES: dict[str, Callable[[AuthUser, dict], Awaitable[str]]] = {
    "RESPONDER_TUTOR": ejecutar_responder_tutor,
    "CREAR_PROGRAMA": ejecutar_crear_programa,
}

ATAJOS = {
    "postulante": [
        pregunta("¿Cómo voy en mi curso?"),
        pregunta("¿Qué documentos me faltan?"),
        pregunta("¿Cómo van mis evidencias?"),
        pregunta("¿Tengo mensajes de mi tutor?"),
    ],
    "tutor": [pregunta("Resumen de mis pendientes"), pregunta("¿Dónde reviso evidencias?")],
    "coordinador": [
        pregunta("Ver mis programas", "Ver programas"),
        pregunta("Resumen de mis pendientes"),
        pregunta("¿Cómo asigno un tutor?"),
    ],
    "admin": [
        pregunta("Ver programas"),
        pregunta("Resumen global del dashboard"),
        pregunta("¿Cómo asigno un coordinador?"),
        pregunta("¿Qué reportes hay?"),
    ],
}


def atajos(user: AuthUser) -> list[dict]:
    vistos, salida = set(), []
    for rol in user.roles:
        for b in ATAJOS.get(rol, []):
            if b["etiqueta"] not in vistos:
                vistos.add(b["etiqueta"])
                salida.append(b)
    if not any(b["mensaje"] == "¿Cómo funciona SGM?" for b in salida):
        salida.insert(0, pregunta("¿Cómo funciona SGM?"))
    return salida[:5]
