"""Orientación en SGM y consulta de programas con los permisos del usuario."""

import re

from sgm_common.auth import AuthUser

from .acciones import Resultado, atajos, enlace, fecha, pregunta
from .busqueda import normalizar
from .servicios import ServicioNoDisponible, llamar

PRIMEROS_PASOS = re.compile(
    r"\b(?:por (?:donde|que) empiezo|guiame para empezar|soy nuev[oa](?: aqui)?|soy nuevit[oa]|"
    r"(?:es )?mi primera vez|recien (?:entre|me registre)|acabo de (?:entrar|registrarme)|como empiezo|no se por donde empezar)\b"
)
EXPLICAR_SGM = re.compile(
    r"\b(?:que es|para que sirve|como funciona|explicame|cuentame (?:de|sobre)|de que trata|informacion sobre)"
    r" (?:sgm|(?:la |esta )?plataforma|(?:el |este )?programa(?: preparatorio)?|(?:el |este )?curso preparatorio)$"
)
CATALOGO = re.compile(
    r"^(?:ver|listar|muestra(?:me)?|dime|que|cuales son|quiero ver|quisiera ver|"
    r"me (?:puedes|podrias) mostrar|(?:puedo|puedes) ver|necesito ver) "
    r"(?:(?:los|mis) )?programas(?: (?:disponibles|activos|abiertos|registrados|hay|tenemos))?$"
)
PROGRAMAS = re.compile(
    r"^(?P<tema>explicame|de que trata|cuentame (?:del|de|sobre)|(?:cual es la )?descripcion (?:del|de)|detalles? (?:del|de)|(?:hablame|informacion) (?:del|de)|"
    r"(?:ver )?(?:las )?convocatorias? (?:del|de)|(?:cuando cierra|fecha de cierre)(?: el| la| de)?) "
    r"(?:(?:el |del )?programa (?:de )?)?(?P<nombre>.+)$"
)
CREAR_GUIA = "Puedo crear el programa por ti. ¿Qué nombre quieres ponerle?"
CREAR = re.compile(
    r"\b(?:crea(?:r|me)?|creo|registre?mos|registra(?:r)?|anade|agrega(?:r)?|hacer) (?:un |el |nuevo )?programa\b"
)
NOMBRE_NUEVO = re.compile(r"(?:\b(?:llamad[oa]|con (?:el )?nombre|que se llame)\s+|:\s*)(.+)$", re.I)
OPCION = re.compile(
    r"(?:(?:quiero|dame|muestrame) )?(?:(?:la|el|opcion|numero) )?(?P<ordinal>[1-4]|primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa])(?: opcion)?"
)
ORDINALES = {"primer": 1, "segund": 2, "tercer": 3, "cuart": 4}
CONTINUAR = re.compile(
    r"(?:y )?(?:de que trata|que incluye|me lo explicas|dame mas detalles|cuentame mas|explicame mas|que sigue)"
)
CUANDO = re.compile(r"(?:y )?(?:cuando cierra|cual es la fecha de cierre|cuando termina|cuando abre|hay convocatoria)")
GUIAS = (
    (
        re.compile(r"\b(?:asign(?:ar|o|ame|acion)|poner|cambiar).*\bcoordinador(?:es)?\b"),
        ("admin",),
        "En Programas y coordinadores, abre el programa, entra a Coordinadores, selecciona a la persona y guarda. "
        "La persona debe tener el rol de coordinador.",
        "Programas y coordinadores",
        "/admin/programas",
    ),
    (
        re.compile(r"\b(?:asign(?:ar|o|ame|acion)|poner|cambiar|reasignar).*\btutor(?:es)?\b"),
        ("coordinador",),
        "En Asignación de tutores, busca la postulación, elige el curso y un tutor, y confirma la asignación.",
        "Asignación de tutores",
        "/coordinador/inscripciones",
    ),
    (
        re.compile(r"\b(?:ver|abrir|consultar|que muestra|para que sirve) (?:el )?(?:dashboard|panel)\b"),
        ("admin", "coordinador"),
        "El Dashboard reúne el avance, el riesgo y los seguimientos. Puedes filtrar por programa y curso "
        "para identificar qué postulantes requieren atención.",
        "Abrir Dashboard",
        "/dashboard",
    ),
    (
        re.compile(r"\b(?:reportes?|export(?:ar|o)|descarg(?:ar|o)|excel|pdf)\b"),
        ("admin", "coordinador"),
        "En Reportes puedes consultar el reporte individual, la matriz de seguimiento y el reporte de cumplimiento. "
        "Elige un reporte, aplica los filtros y usa el formato de exportación disponible.",
        "Abrir Reportes",
        "/reportes",
    ),
    (
        re.compile(
            r"\b(?:crear|registrar|agregar|cambiar|gestion(ar|o)|asign(ar|o)|donde|quiero).*\b(?:usuarios?|roles?)\b"
        ),
        ("admin",),
        "En Usuarios y roles, busca a la persona por nombre o correo, abre su registro y revisa sus roles. "
        "Puedes guardar los cambios desde esa pantalla.",
        "Usuarios y roles",
        "/admin/usuarios",
    ),
    (
        re.compile(
            r"\b(?:como|donde|quiero|necesito)\s+(?:me\s+)?(?:inscrib\w*|postular\w*|postulo|matricul\w*)\b|^inscripcion$"
        ),
        ("postulante",),
        "Primero completa tu perfil y acepta el consentimiento. Luego elige un programa con convocatoria abierta. "
        "Cuando coordinación te asigne curso y tutor, podrás confirmar la inscripción desde la misma pantalla.",
        "Abrir Inscripción",
        "/postulante/inscripcion",
    ),
    (
        re.compile(r"\b(?:subir|subo|cargar|cargo|entregar|entrego).*\b(?:evidencias?|actividades?)\b"),
        ("postulante",),
        "En Mis actividades, abre la actividad y adjunta el archivo o enlace que te piden. Envíalo a revisión. "
        "Desde ahí podrás ver el estado y cualquier observación.",
        "Mis actividades",
        "/postulante/actividades",
    ),
    (
        re.compile(r"\b(?:revisar|reviso|aprobar|rechazar|donde).*\bevidencias?\b"),
        ("tutor", "coordinador"),
        "Abre Evidencias por revisar, selecciona la entrega y revisa el archivo o enlace. "
        "Desde la pantalla puedes aprobarla o rechazarla con una observación.",
        "Evidencias por revisar",
        "/tutor/evidencias",
    ),
)


def enlaces_programas(user: AuthUser) -> list[dict]:
    if "admin" in user.roles:
        return [enlace("Programas y coordinadores", "/admin/programas")]
    if "coordinador" in user.roles:
        return [enlace("Mis programas", "/coordinador/programas")]
    if "postulante" in user.roles:
        return [enlace("Abrir Inscripción", "/postulante/inscripcion")]
    return []


def ultimo_bot(historial: list[dict]) -> dict:
    return next((m for m in reversed(historial) if m.get("emisor") == "BOT"), {})


def expandir_seguimiento(mensaje: str, historial: list[dict]) -> str:
    ultimo = ultimo_bot(historial)
    texto = normalizar(mensaje)
    botones = [
        b
        for b in (ultimo.get("acciones") or [])
        if isinstance(b, dict)
        and b.get("tipo") == "PREGUNTA"
        and isinstance(b.get("etiqueta"), str)
        and isinstance(b.get("mensaje"), str)
        and 0 < len(b["mensaje"]) <= 1000
    ]
    ordinal = OPCION.fullmatch(texto)
    if ordinal and botones:
        palabra = ordinal["ordinal"]
        indice = (
            int(palabra)
            if palabra.isdigit()
            else next(numero for prefijo, numero in ORDINALES.items() if palabra.startswith(prefijo))
        )
        if indice <= len(botones):
            return botones[indice - 1]["mensaje"]
    for boton in botones:
        if texto == normalizar(boton["etiqueta"]):
            return boton["mensaje"]
    if CUANDO.fullmatch(texto):
        return next((b["mensaje"] for b in botones if b["mensaje"].startswith("Ver convocatorias de «")), mensaje)
    if CONTINUAR.fullmatch(texto) and len(botones) == 1:
        return botones[0]["mensaje"]
    if ultimo.get("contenido", "").startswith("Tu tutor te escribió"):
        encargo = re.match(r"\s*(?:dile|respondele|respóndele) que (.+)", mensaje, re.I)
        if encargo:
            return "Dile a mi tutor que " + encargo[1]
    if ultimo.get("contenido", "").startswith(CREAR_GUIA):
        nombre = re.match(r"\s*(?:se llama|el nombre es|llamalo|ponle)\s+(.+)", mensaje, re.I)
        if nombre:
            return "Crea un programa llamado " + nombre[1]
        if (
            3 <= len(mensaje.strip()) <= 150
            and not re.match(
                r"^(?:no|si|dale|cancela|olvida|ayuda|quiero|como|que|donde|cuando|ver|hola|gracias)\b", texto
            )
            and "?" not in mensaje
        ):
            return "Crea un programa llamado " + mensaje
    return mensaje


def explicar(user: AuthUser) -> Resultado:
    return Resultado(
        "SGM acompaña a los postulantes a maestría durante su curso preparatorio. "
        "Al postular, eligen un programa. Coordinación les asigna un curso y un tutor, y luego confirman la inscripción.\n\n"
        "Durante el curso entregan actividades y evidencias. El tutor o el coordinador las revisa, "
        "y SGM muestra el avance, los plazos y el semáforo de riesgo.\n\n"
        "¿Por dónde quieres empezar?",
        atajos(user),
    )


def primeros_pasos(user: AuthUser) -> Resultado:
    if "admin" in user.roles:
        return Resultado(
            "Puedes empezar por revisar los programas registrados. Desde esa pantalla podrás crear un programa y "
            "asignarle coordinadores. Si prefieres, puedo mostrarte el catálogo o pedirte el nombre para crearlo aquí.",
            enlaces_programas(user) + [pregunta("Ver programas"), pregunta("Quiero crear un programa")],
        )
    if "coordinador" in user.roles:
        return Resultado(
            "Abre Mis programas y elige uno de los que tienes asignados. Desde allí puedes gestionar "
            "la convocatoria, preparar el curso y sus actividades. Cuando haya postulantes, asigna un curso y un tutor.",
            enlaces_programas(user)
            + [pregunta("Ver mis programas", "Ver programas"), pregunta("¿Cómo asigno un tutor?")],
        )
    if "tutor" in user.roles:
        return Resultado(
            "Empieza por Mis postulantes para ver a quién acompañas. Después revisa las evidencias "
            "pendientes y registra el seguimiento que corresponda.",
            [enlace("Mis postulantes", "/tutor/postulantes"), pregunta("Resumen de mis pendientes")],
        )
    return Resultado(
        "Para comenzar, revisa tu perfil y el consentimiento. Luego abre Inscripción y elige un programa "
        "con convocatoria abierta. Cuando coordinación te asigne curso y tutor, podrás confirmar la inscripción.",
        [
            enlace("Abrir mi perfil", "/postulante/perfil"),
            enlace("Abrir Inscripción", "/postulante/inscripcion"),
            pregunta("Ver programas abiertos"),
        ],
    )


def orientar(user: AuthUser, mensaje: str, texto: str, historial: list[dict]) -> Resultado | None:
    if PRIMEROS_PASOS.search(texto):
        return primeros_pasos(user)
    if EXPLICAR_SGM.search(texto) or texto in {"explicame el programa", "como funciona esto", "de que trata esto"}:
        return explicar(user)
    if CREAR.search(texto):
        if texto.startswith("no "):
            return Resultado("Entendido. Si quieres, puedo ayudarte con otra tarea.", atajos(user))
        if not any(r in user.roles for r in ("admin", "coordinador")):
            return Resultado("La creación de programas corresponde a administración y coordinación.", atajos(user))
        nombre = NOMBRE_NUEVO.search(mensaje)
        nombre = nombre[1].strip().strip('«»"') if nombre else ""
        if len(nombre) < 3 or len(nombre) > 150:
            detalle = " El nombre debe tener entre 3 y 150 caracteres." if nombre else ""
            return Resultado(
                CREAR_GUIA + detalle + " También puedes usar «Nuevo programa» desde la pantalla de programas.",
                enlaces_programas(user),
            )
        return Resultado(
            f"Voy a crear el programa «{nombre}». ¿Confirmas?",
            por_confirmar={"tipo": "CREAR_PROGRAMA", "payload": {"nombre": nombre}, "resumen": f"Crear {nombre}"},
        )
    if re.fullmatch(r"(?:si|confirmo|hazlo|adelante)", texto) and any(
        b.get("tipo") == "CONFIRMAR" for b in (ultimo_bot(historial).get("acciones") or [])
    ):
        return Resultado("Para autorizar la acción, usa el botón «Sí, hazlo» del mensaje anterior.")
    if CONTINUAR.fullmatch(texto) or texto in {"si", "no se", "eso", "esto", "cual", "quiero hacer esto"}:
        return Resultado("¿Qué opción te interesa? También puedes decirme qué quieres hacer.", atajos(user))
    for patron, roles, explicacion, etiqueta, ruta in GUIAS:
        if patron.search(texto) and any(r in user.roles for r in roles):
            if ruta == "/tutor/evidencias" and "tutor" not in user.roles:
                ruta = "/coordinador/evidencias"
            return Resultado(
                explicacion, [enlace(etiqueta, ruta), pregunta("Ver otras opciones", "¿Qué puedes hacer?")]
            )
    return None


def seleccionar_programas(programas: dict, nombre: str, etiqueta: str | None, programa_id: str | None) -> dict:
    if etiqueta is not None:
        originales = {id_: item for id_, item in programas.items() if item["nombre"] == etiqueta}
        if originales:
            return originales
        nombre = normalizar(etiqueta)
    if not nombre:
        return {programa_id: programas[programa_id]} if programa_id in programas else {}

    nombres = {id_: normalizar(item["nombre"]) for id_, item in programas.items()}
    exactos = {id_: programas[id_] for id_, normalizado in nombres.items() if nombre == normalizado}
    return exactos or {id_: programas[id_] for id_, normalizado in nombres.items() if nombre in normalizado}


async def catalogo(user: AuthUser, mensaje: str, programa_id: str | None) -> Resultado | None:
    texto = normalizar(mensaje)
    solicitud = PROGRAMAS.fullmatch(texto)
    listar = bool(CATALOGO.fullmatch(texto) or texto in {"hay convocatorias", "que convocatorias hay"})
    ver_convocatorias = bool(solicitud and ("convocatoria" in solicitud["tema"] or "cierre" in solicitud["tema"]))
    mi_programa = texto in {"mi programa", "el programa", "que hay en mi programa", "explicame mi programa"}
    if not (listar or solicitud or mi_programa):
        return None

    gestor = any(r in user.roles for r in ("admin", "coordinador"))
    enlaces = enlaces_programas(user)
    if not gestor and "postulante" not in user.roles:
        return Resultado(
            "Como tutor puedes consultar los cursos de tus postulantes desde Mis postulantes.",
            [enlace("Mis postulantes", "/tutor/postulantes")],
        )

    ruta = "/programas" if gestor else "/programas/con-convocatoria-abierta"
    consulta = {"size": 100}
    try:
        resultado = await llamar(user, "academic", "GET", ruta, consulta)
        programas = {}
        for item in resultado["items"]:
            id_programa = item["id"] if gestor else item["programaId"]
            programas.setdefault(id_programa, item)
        if not gestor and not listar:
            propias = await llamar(user, "academic", "GET", "/me/postulaciones", {"size": 100})
            postulaciones = propias["items"]
            for item in postulaciones:
                programas.setdefault(item["programaId"], {"nombre": item["programaNombre"]})
            if mi_programa and not programa_id and len(postulaciones) == 1:
                programa_id = postulaciones[0]["programaId"]
        if not programas:
            texto_vacio = (
                "No encontré programas en tu catálogo."
                if gestor
                else "Por ahora no hay convocatorias abiertas con cupo."
            )
            return Resultado(texto_vacio, enlaces)
        nombre = solicitud["nombre"].removeprefix("la ").removeprefix("el ") if solicitud and not mi_programa else ""
        if nombre in {"programa", "mi programa", "el programa", "este programa", "las convocatorias"}:
            nombre = ""
        entre_comillas = re.search(r"«(.+)»\s*[.!?]*$", mensaje, re.DOTALL) if solicitud else None
        etiqueta = entre_comillas[1] if entre_comillas else None
        elegidos = seleccionar_programas(programas, nombre, etiqueta, programa_id)
        if not listar and len(elegidos) == 1:
            seleccion, item = next(iter(elegidos.items()))
            nombre = item["nombre"]
            if ver_convocatorias and gestor:
                datos = await llamar(user, "academic", "GET", f"/programas/{seleccion}/convocatorias", {"size": 8})
                filas = datos["items"]
                if not filas:
                    return Resultado(f"«{nombre}» aún no tiene convocatorias registradas.", enlaces)
                lineas = [
                    f"• {c['nombre']} ({c['estado'].lower()}) del {fecha(c['fechaInicio'])} al {fecha(c['fechaCierre'])}"
                    for c in filas
                ]
                return Resultado(f"Estas son las convocatorias de «{nombre}»:\n\n" + "\n".join(lineas), enlaces)
            contenido = [f"«{nombre}»."]
            if item.get("descripcion"):
                contenido.append(item["descripcion"][:700])
            elif gestor:
                contenido.append("El catálogo todavía no tiene una descripción para este programa.")
            if gestor:
                contenido.append("Estado: activo." if item.get("activo") else "Estado: inactivo.")
                enlaces.append(pregunta("Ver convocatorias", f"Ver convocatorias de «{nombre}»"))
            elif item.get("convocatoriaNombre"):
                contenido.append(
                    f"La convocatoria «{item['convocatoriaNombre']}» cierra el {fecha(item['fechaCierre'])}."
                )
            else:
                contenido.append("Ya tienes una postulación para este programa. En Inscripción puedes ver su estado.")
            return Resultado("\n\n".join(contenido), enlaces)

        candidatos = list((elegidos or programas).values())[:4]
        if listar or elegidos:
            introduccion = "Estos son algunos de los programas a los que tienes acceso."
        elif nombre:
            introduccion = "No encontré un programa con ese nombre entre los visibles para tu cuenta."
        else:
            introduccion = "Puedo explicarte un programa en particular."
        return Resultado(
            f"{introduccion} Elige uno o escribe su nombre.",
            [pregunta(item["nombre"], f"Explícame el programa «{item['nombre']}»") for item in candidatos] + enlaces,
        )
    except ServicioNoDisponible:
        return Resultado(
            "No pude consultar el catálogo de Academic en este momento. Puedes abrirlo desde aquí.", enlaces
        )
