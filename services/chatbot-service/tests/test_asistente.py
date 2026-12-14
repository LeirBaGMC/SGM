from app import intenciones
from app.acciones import extraer_respuesta, fecha, pct
from app.busqueda import mejor_faq
from app.n8n import botones_validos, herramientas_para
from sgm_common.auth import AuthUser


def usuario(*roles: str) -> AuthUser:
    return AuthUser(sub="u1", username="u1", roles=roles, access_token="t")


FAQS = [
    {
        "id": "1",
        "pregunta": "¿Cómo me inscribo en un curso preparatorio?",
        "respuesta": "Entra a Inscripción.",
        "programa_id": None,
    },
    {"id": "2", "pregunta": "¿Qué documentos debo subir?", "respuesta": "Cédula y título.", "programa_id": None},
]


def test_faq_por_palabras_clave():
    assert mejor_faq("como me inscribo al curso", FAQS).faq["id"] == "1"
    assert mejor_faq("hay becas para la maestria", FAQS) is None


def test_saludo_no_se_escala():
    assert intenciones.es_saludo(intenciones.normal("Hola!"))
    assert not intenciones.es_saludo(intenciones.normal("Hola, ¿cómo voy?"))
    r = intenciones.saludo(usuario("postulante"), "Ana María")
    assert "Hola, Ana María" in r.texto
    assert r.botones


def test_intenciones_respetan_el_rol():
    texto = intenciones.normal("¿Cómo voy en mi curso?")
    assert intenciones.herramienta_para(usuario("postulante"), texto).nombre == "consultar_avance"
    assert intenciones.herramienta_para(usuario("tutor"), texto) is None
    texto = intenciones.normal("como van mis evidencias")
    assert intenciones.herramienta_para(usuario("postulante"), texto).nombre == "estado_evidencias"
    texto = intenciones.normal("resumen de mis pendientes")
    assert intenciones.herramienta_para(usuario("coordinador"), texto).nombre == "resumen_coordinador"


def test_extraer_respuesta_al_tutor():
    assert extraer_respuesta("Responder al tutor: ya lo subí") == "ya lo subí"
    assert extraer_respuesta("dile a mi tutor que mañana entrego") == "Mañana entrego"
    assert extraer_respuesta("Hola, avísale a mi tutor que mañana tengo clase con Ana") == "Mañana tengo clase con Ana"
    assert extraer_respuesta("Envíale un mensaje a mi tutor: Ya subí el PDF") == "Ya subí el PDF"
    assert extraer_respuesta("No le digas al tutor: ya lo subí") == ""
    assert extraer_respuesta("tengo mensajes de mi tutor?") == ""


def test_n8n_solo_propone_preguntas_y_enlaces_internos():
    botones = botones_validos(
        [
            {"tipo": "ENLACE", "etiqueta": "Avance", "ruta": "/postulante/avance"},
            {"tipo": "ENLACE", "etiqueta": "Fuera", "ruta": "https://malo.example"},
            {"tipo": "CONFIRMAR", "etiqueta": "x", "accionId": "y"},
            {"tipo": "PREGUNTA", "etiqueta": "¿Cómo voy?", "mensaje": "¿Cómo voy?"},
        ]
    )
    assert [b["etiqueta"] for b in botones] == ["Avance", "¿Cómo voy?"]


def test_n8n_recibe_solo_herramientas_del_rol():
    nombres = {h["nombre"] for h in herramientas_para(usuario("tutor"))}
    assert nombres == {"resumen_tutor"}


def test_fecha_y_avance_coinciden_con_la_interfaz_ecuatoriana():
    assert fecha("2026-12-17T04:59:59Z") == "16/12/2026"
    assert fecha("2026-12-17T05:00:00Z") == "17/12/2026"
    assert fecha("2026-12-16") == "16/12/2026"
    assert pct(12.5) == "13 %"
