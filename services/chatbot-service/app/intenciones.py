"""Detección de intención por reglas (sin IA). Orden: charla → acciones → guía de pantallas.
Lo que no encaja sigue a la búsqueda en la FAQ y, si tampoco, a la bandeja del coordinador."""

import re

from sgm_common.auth import AuthUser

from .acciones import HERRAMIENTAS, Resultado, atajos, enlace
from .busqueda import normalizar

SALUDOS = re.compile(
    r"(hola|holi|buen[oa]s?( dias| tardes| noches)?|hey|que tal|saludos)( (sgm|asistente|bot|alma|de nuevo|como estas))?"
)
GRACIAS = re.compile(r"(gracias|muchas gracias|ok|okay|vale|listo|perfecto|genial)( alma)?")
AYUDA = re.compile(
    r"\b(?:que(?: (?:no ?mas|mas|cosas))? (?:puedes|podes|sabes) hacer|"
    r"(?:como|en que) (?:me )?(?:(?:puedes|podes) ayudar|ayudas)|que (?:opciones|funciones) (?:hay|tengo)|"
    r"como te uso|(?:muestra(?:me)?|ver) (?:las |otras )?opciones)\b|^(?:ayuda|ayudame|menu|opciones|como funciona)$"
)

# (patrón, herramienta). El primero que coincide y que el rol puede usar, gana.
REGLAS: list[tuple[re.Pattern, str]] = [
    (
        re.compile(r"(responde|contesta|dile|avisale|enviale).*(tutor)|(mensaje|mensajes|escribio).*(tutor)"),
        "responder_tutor",
    ),
    (
        re.compile(r"(como voy|mi avance|mi progreso|cuanto llevo|como va mi curso|cuanto me falta|mis notas)"),
        "consultar_avance",
    ),
    (
        re.compile(
            r"(documento|documentos|cedula|pasaporte|titulo|hoja de vida).*(falta|faltan|subi|tengo|cargad|estado)|"
            r"(falta|faltan|que).*(documento|documentos)"
        ),
        "estado_documentos",
    ),
    (
        re.compile(
            r"(evidencia|evidencias|entrega|entregas).*(van|estado|aprobad|rechazad|revision|como)|"
            r"(van|estan|como|estado).*(evidencia|entregas)|(rechaz|aprob).*(evidencia)"
        ),
        "estado_evidencias",
    ),
    (re.compile(r"(resumen|pendientes|que tengo|por revisar|en riesgo|mi dia|novedades)"), "resumen_tutor"),
    (re.compile(r"(resumen|pendientes|que tengo|consultas|en riesgo|mi dia|novedades)"), "resumen_coordinador"),
    (
        re.compile(
            r"(resumen|datos|cifras|estadisticas|indicadores|metricas).*(dashboard|panel|global)|resumen global"
        ),
        "resumen_admin",
    ),
]

# Guía: a qué pantalla ir para hacer algo. (palabras, etiqueta, ruta, roles)
GUIA: list[tuple[re.Pattern, str, str, tuple[str, ...]]] = [
    (
        re.compile(r"(subir|subo|cargar|cargo|donde).*(documento)"),
        "Ir a Mis documentos",
        "/postulante/documentos",
        ("postulante",),
    ),
    (
        re.compile(r"(subir|subo|cargar|cargo|entregar|entrego|donde).*(evidencia|actividad|tarea)"),
        "Ir a Mis actividades",
        "/postulante/actividades",
        ("postulante",),
    ),
    (re.compile(r"(inscrib|postular|matricul)"), "Ir a Inscripción", "/postulante/inscripcion", ("postulante",)),
    (
        re.compile(r"(perfil|mis datos|actualizar datos|consentimiento)"),
        "Ir a Perfil",
        "/postulante/perfil",
        ("postulante",),
    ),
    (re.compile(r"(revisar|aprobar|rechazar).*(evidencia)"), "Revisar evidencias", "/tutor/evidencias", ("tutor",)),
    (re.compile(r"(seguimiento|registrar contacto|caso)"), "Ir a Mis postulantes", "/tutor/postulantes", ("tutor",)),
    (
        re.compile(r"(asignar|asigno).*(tutor|curso)"),
        "Asignación de tutores",
        "/coordinador/inscripciones",
        ("coordinador", "admin"),
    ),
    (
        re.compile(r"(convocatoria|curso|actividad|ponderacion)"),
        "Ir a Mis programas",
        "/coordinador/programas",
        ("coordinador",),
    ),
    (re.compile(r"(reporte|exportar|excel|pdf)"), "Ir a Reportes", "/reportes", ("admin", "coordinador")),
    (re.compile(r"(pregunta frecuente|faq)"), "Preguntas frecuentes", "/coordinador/faq", ("coordinador",)),
]

CAPACIDADES = {
    "postulante": [
        "decirte cómo vas en tu curso y qué te falta",
        "revisar qué documentos ya subiste y cuáles faltan",
        "contarte el estado de tus evidencias y por qué se rechazó alguna",
        "mostrarte los mensajes de tu tutor y responderle por ti (te pido confirmación antes de enviar)",
    ],
    "tutor": ["resumirte las evidencias por revisar y tus postulantes en riesgo"],
    "coordinador": [
        "revisar tus programas y resumir las consultas escaladas y el riesgo",
        "crear un programa con tu confirmación y guiarte para asignar cursos y tutores",
    ],
    "admin": [
        "mostrarte los programas registrados y sus convocatorias",
        "consultar el resumen global del dashboard y ayudarte a encontrar reportes",
        "crear un programa con tu confirmación y guiarte para asignar coordinadores o gestionar usuarios",
    ],
}


def puede(user: AuthUser, roles: tuple[str, ...]) -> bool:
    return any(r in user.roles for r in roles)


def herramienta_para(user: AuthUser, texto: str):
    for patron, nombre in REGLAS:
        h = HERRAMIENTAS[nombre]
        if patron.search(texto) and puede(user, h.roles):
            return h
    return None


def guia_para(user: AuthUser, texto: str) -> list[dict]:
    return [enlace(et, ruta) for patron, et, ruta, roles in GUIA if patron.search(texto) and puede(user, roles)][:2]


def es_saludo(texto: str) -> bool:
    return SALUDOS.fullmatch(texto) is not None


def saludo(user: AuthUser, nombre: str = "") -> Resultado:
    hola = f"¡Hola{', ' + nombre if nombre else ''}! Soy Alma, tu asistente de SGM."
    return Resultado(f"{hola} Cuéntame qué quieres hacer y te ayudo. También puedes elegir una opción.", atajos(user))


def charla(user: AuthUser, texto: str) -> Resultado | None:
    if GRACIAS.fullmatch(texto):
        return Resultado("¡Con gusto! Si necesitas algo más, aquí estoy.", atajos(user))
    if AYUDA.search(texto):
        cosas = [c for rol in user.roles for c in CAPACIDADES.get(rol, [])]
        lista = "\n".join(f"• {c}" for c in cosas)
        texto_ayuda = "Puedo explicarte cómo funciona SGM y ayudarte con las tareas de tu cuenta."
        if lista:
            texto_ayuda += f"\n\nCon tu rol puedo:\n{lista}"
        return Resultado(f"{texto_ayuda}\n\n¿Qué te gustaría hacer primero?", atajos(user))
    return None


def normal(texto: str) -> str:
    return " ".join(normalizar(texto).split())
