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
AYUDA_BREVE = {
    "ayuda",
    "ayudame",
    "menu",
    "opciones",
    "como funciona",
    "como te uso",
    "que haces",
    "que haces aqui",
}
REPREGUNTA_AYUDA = re.compile(
    r"^(?:(?:pero|y|entonces|bien|ok) )*(?:que mas|algo mas|otras opciones|otros ejemplos|mas ejemplos|dame ejemplos)$"
)
ACCIONES_GENERALES = {
    "ayuda",
    "ayudame",
    "ayudar",
    "ayudarme",
    "ayudas",
    "decir",
    "explicar",
    "explicarme",
    "guiar",
    "guiarme",
    "hacer",
    "haces",
    "mostrar",
    "mostrarme",
    "ofrecer",
    "ofrecerme",
    "pedir",
    "pedirte",
    "preguntar",
    "preguntarte",
    "servir",
    "sirves",
}
OPCIONES_GENERALES = {"capacidades", "ejemplo", "ejemplos", "funciones", "opciones", "tareas", "trabajos", "usos"}
VERBOS_CAPACIDAD = {
    "hay",
    "haces",
    "pueda",
    "pude",
    "puedo",
    "puede",
    "puedes",
    "podemos",
    "podes",
    "podria",
    "podrias",
    "sabes",
    "sirves",
    "tengo",
    "tienes",
}
VOCABULARIO_AYUDA = (
    ACCIONES_GENERALES
    | OPCIONES_GENERALES
    | VERBOS_CAPACIDAD
    | set(
        """a acerca aca ademas algo alma al ahi aqui asistente aver a ver bueno con como cosa cosas cuales cual cuenta
    cuentame dame da de del dentro dime el ella en entonces es esta esto favor general gracias haber hay hola la las
    lo los mas me men menu mira mostrar muestra muestrame mi no nomas nos otra otras otros otro para pero poquito por
    preguntarte que quiero quisiera saber se sgm solo tal te tipo todo tu un una usar uso util utilidad y yo""".split()
    )
)
INTRO_AYUDA = "Con tu rol puedo ayudarte con tareas como estas."
INTRO_EJEMPLOS = "También puedes pedírmelo así."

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
    "admin": (
        (
            ("Ver programas", "te muestro el catálogo y las convocatorias"),
            ("Dame el resumen global del dashboard", "te doy las cifras que registra SGM"),
            ("Quiero crear un programa", "te pido el nombre y tu confirmación"),
            ("¿Cómo asigno un coordinador?", "te explico los pasos y abro la pantalla"),
        ),
        (
            ("¿Qué reportes hay?", "te indico qué reportes puedes consultar y exportar"),
            ("Quiero cambiar los roles de un usuario", "te guío hasta Usuarios y roles"),
        ),
    ),
    "coordinador": (
        (
            ("Ver mis programas", "te muestro los programas que tienes asignados"),
            ("Resumen de mis pendientes", "reviso consultas escaladas y el riesgo de tus programas"),
            ("¿Cómo asigno un tutor?", "te explico cómo elegir un curso y un tutor"),
        ),
        (
            ("Quiero crear un programa", "te pido el nombre y tu confirmación"),
            ("¿Dónde reviso evidencias?", "te llevo a las entregas que requieren revisión"),
        ),
    ),
    "tutor": (
        (
            ("Resumen de mis pendientes", "reviso tus evidencias y postulantes en riesgo"),
            ("¿Dónde reviso evidencias?", "te guío hasta las entregas pendientes"),
        ),
        (("¿Cómo registro un seguimiento?", "te llevo a Mis postulantes"),),
    ),
    "postulante": (
        (
            ("¿Cómo voy en mi curso?", "consulto tu avance"),
            ("¿Qué documentos me faltan?", "reviso qué documentos has cargado y cuáles faltan"),
            ("¿Cómo van mis evidencias?", "consulto el estado de tus entregas"),
            ("¿Tengo mensajes de mi tutor?", "te muestro los seguimientos pendientes de respuesta"),
        ),
        (
            ("¿Cómo me inscribo?", "te explico los pasos de la inscripción"),
            ("Quiero subir una evidencia", "te guío hasta Mis actividades"),
            ("Responder al tutor: ya subí mi evidencia", "preparo tu respuesta y te pido confirmar el envío"),
        ),
    ),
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


def solicita_ayuda(texto: str) -> bool:
    if texto in AYUDA_BREVE:
        return True
    palabras = set(texto.split())
    if not palabras <= VOCABULARIO_AYUDA:
        return False
    consulta = bool(palabras & {"q", "que", "cual", "cuales", "como"})
    capacidad = bool(palabras & (VERBOS_CAPACIDAD | ACCIONES_GENERALES | OPCIONES_GENERALES))
    pedir_ejemplos = bool(palabras & {"dame", "da", "dime", "muestra", "muestrame", "ver", "quiero"}) and bool(
        palabras & OPCIONES_GENERALES
    )
    pedir_ayuda = bool(palabras & {"ayuda", "ayudame", "ayudar", "ayudarme", "ayudas"})
    return (consulta and capacidad) or pedir_ejemplos or pedir_ayuda


def charla(user: AuthUser, texto: str, respuesta_previa: str = "") -> Resultado | None:
    if GRACIAS.fullmatch(texto):
        return Resultado("¡Con gusto! Si necesitas algo más, aquí estoy.", atajos(user))
    if re.fullmatch(
        r"(?:hoy |ahora |yo )?(?:me siento|estoy|me encuentro) (?:muy |bastante |super )?"
        r"(?:bien|feliz|content[oa]|alegre|genial|tranquil[oa])(?: hoy)?",
        texto,
    ):
        return Resultado("¡Me alegra saber que te sientes bien! 😊 ¿Qué te gustaría hacer hoy en SGM?", atajos(user))
    if re.fullmatch(
        r"(?:hoy |ahora |yo )?(?:me siento|estoy|me encuentro) (?:muy |bastante |un poco )?"
        r"(?:mal|triste|cansad[oa]|estresad[oa]|preocupad[oa]|nervios[oa])(?: hoy)?",
        texto,
    ):
        return Resultado(
            "Siento que estés pasando por un momento difícil. Podemos ir con calma. "
            "¿Hay algo de SGM con lo que quieras que te ayude?",
            atajos(user),
        )

    if re.search(r"\b(?:tu nombre|como te llamas|quien eres)\b", texto):
        return Resultado("Me llamo Alma y soy tu asistente de SGM. ¿Qué te gustaría hacer?", atajos(user))
    if re.search(
        r"\b(?:otro nombre|cambiar(?:te)? (?:el |tu )?nombre|ponerte (?:un )?nombre|llamarte de otra forma)\b", texto
    ):
        return Resultado(
            "Me llamo Alma. Puedes llamarme como prefieras durante nuestra conversación. "
            "Estoy aquí para ayudarte con SGM. ¿Qué te gustaría hacer?",
            atajos(user),
        )

    sigue_ayuda = respuesta_previa.startswith((INTRO_AYUDA, INTRO_EJEMPLOS))
    repregunta = bool(sigue_ayuda and REPREGUNTA_AYUDA.fullmatch(texto))
    if not (solicita_ayuda(texto) or repregunta):
        return None

    pide_variantes = repregunta or bool(
        sigue_ayuda
        and set(texto.split()) & {"ejemplo", "ejemplos", "mas", "nomas", "otras", "otros", "pedir", "pedirte"}
    )
    ejemplos_extra = pide_variantes and not respuesta_previa.startswith(INTRO_EJEMPLOS)
    grupo = 1 if ejemplos_extra else 0
    ejemplos = {
        frase: explicacion for rol in user.roles for frase, explicacion in CAPACIDADES.get(rol, ((), ()))[grupo]
    }
    lista = "\n".join(f"• «{frase}» — {explicacion}." for frase, explicacion in ejemplos.items())
    inicio = INTRO_EJEMPLOS if ejemplos_extra else INTRO_AYUDA
    return Resultado(f"{inicio}\n\n{lista}\n\n¿Cuál hacemos primero?", atajos(user))


def normal(texto: str) -> str:
    return normalizar(texto)
