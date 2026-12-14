from unittest.mock import AsyncMock
from types import SimpleNamespace

import pytest
from app import acciones, orientacion, routes
from sgm_common.auth import AuthUser


def usuario(*roles: str) -> AuthUser:
    return AuthUser(sub="u", username="u", roles=roles, access_token="de-prueba")


async def decidir(user, mensaje, historial=None, programa=None):
    return await routes.decidir(
        user, routes.Pregunta(mensaje=mensaje, programaId=programa), [], "test", historial or []
    )


@pytest.mark.asyncio
async def test_accion_reconocida_tiene_prioridad_sobre_respuesta_generativa(monkeypatch):
    ejecutar = AsyncMock(return_value=SimpleNamespace(texto="Avance consultado", botones=[], por_confirmar=None))
    herramienta = SimpleNamespace(ejecutar=ejecutar, descripcion="Consultar avance")
    monkeypatch.setattr(routes.intenciones, "herramienta_para", lambda *_: herramienta)
    n8n = AsyncMock()
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    respuesta, _, _, _, respondida = await decidir(usuario("postulante"), "muéstrame mi avance")
    assert respondida and respuesta == "Avance consultado"
    ejecutar.assert_awaited_once()
    n8n.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("mensaje", ["que nomas puedes hacer?", "¿Qué no más puedes hacer?", "¿en qué me ayudas?"])
async def test_alma_entiende_preguntas_de_ayuda_de_un_administrador(monkeypatch, mensaje):
    n8n = AsyncMock()
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    respuesta, _, botones, _, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and "resumen global del dashboard" in respuesta
    assert {"Ver programas", "Resumen global del dashboard"} <= {b["etiqueta"] for b in botones}
    n8n.assert_not_awaited()


@pytest.mark.asyncio
async def test_explica_sgm_y_guia_con_el_enlace_correcto():
    respuesta, _, botones, _, respondida = await decidir(usuario("admin"), "explícame el programa")
    assert respondida and "curso preparatorio" in respuesta and "evidencias" in respuesta
    anterior = {"emisor": "BOT", "contenido": respuesta, "acciones": botones}
    respuesta, _, botones, _, respondida = await decidir(usuario("admin"), "Cómo asigno un coordinador", [anterior])
    assert respondida and "selecciona a la persona" in respuesta
    assert botones[0]["ruta"] == "/admin/programas"


@pytest.mark.asyncio
async def test_catalogo_con_opciones_y_fechas_en_el_mismo_hilo(monkeypatch):
    api = AsyncMock(
        side_effect=[
            {"items": [{"id": "p", "nombre": "Analítica · Datos", "descripcion": "Datos y decisión.", "activo": True}]},
            {"items": [{"id": "p", "nombre": "Analítica · Datos", "descripcion": "Datos y decisión.", "activo": True}]},
            {"items": [{"id": "p", "nombre": "Analítica · Datos", "descripcion": "Datos y decisión.", "activo": True}]},
            {
                "items": [
                    {
                        "nombre": "Cohorte verano",
                        "fechaInicio": "2026-12-20",
                        "fechaCierre": "2027-01-10",
                        "estado": "PUBLICADA",
                    }
                ]
            },
        ]
    )
    monkeypatch.setattr(orientacion, "llamar", api)
    actor = usuario("admin")
    respuesta, _, botones, _, respondida = await decidir(actor, "Ver programas")
    assert respondida and botones[0]["etiqueta"] == "Analítica · Datos"
    respuesta, _, botones, _, respondida = await decidir(
        actor, "la primera opción", [{"emisor": "BOT", "contenido": respuesta, "acciones": botones}]
    )
    assert respondida and "Datos y decisión." in respuesta
    respuesta, _, _, _, respondida = await decidir(
        actor, "¿y cuándo cierra?", [{"emisor": "BOT", "contenido": respuesta, "acciones": botones}]
    )
    assert respondida and "10/01/2027" in respuesta
    api.assert_awaited_with(actor, "academic", "GET", "/programas/p/convocatorias", {"size": 8})


@pytest.mark.asyncio
async def test_prepara_creacion_con_nombre_y_espera_confirmacion(monkeypatch):
    api = AsyncMock(return_value={"nombre": "Gestión Sostenible"})
    monkeypatch.setattr(acciones, "llamar", api)
    actor = usuario("coordinador")
    respuesta, _, botones, accion, _ = await decidir(actor, "Quiero crear un programa")
    assert "Qué nombre" in respuesta and not accion
    respuesta, _, _, accion, _ = await decidir(
        actor, "Gestión Sostenible", [{"emisor": "BOT", "contenido": respuesta, "acciones": botones}]
    )
    assert accion["tipo"] == "CREAR_PROGRAMA" and "¿Confirmas?" in respuesta
    api.assert_not_awaited()
    assert "Gestión Sostenible" in await acciones.EJECUTORES[accion["tipo"]](actor, accion["payload"])
    api.assert_awaited_once_with(actor, "academic", "POST", "/programas", json={"nombre": "Gestión Sostenible"})


@pytest.mark.asyncio
async def test_impide_crear_programa_sin_rol_y_texto_no_confirma_la_accion(monkeypatch):
    n8n = AsyncMock()
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    respuesta, _, _, accion, _ = await decidir(usuario("postulante"), "Crea un programa llamado Gestión Sostenible")
    assert "administración y coordinación" in respuesta and not accion
    ultima = {"emisor": "BOT", "acciones": [{"tipo": "CONFIRMAR", "etiqueta": "Sí, hazlo", "accionId": "a"}]}
    respuesta, _, _, accion, _ = await decidir(usuario("admin"), "sí", [ultima])
    assert "usa el botón" in respuesta and not accion
    n8n.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("seleccion", ["por botón", "por nombre"])
async def test_catalogo_reconoce_programa_con_separador_y_prioriza_el_nombre_exacto(monkeypatch, seleccion):
    nombre = "Auditoría AWS · Programa de prueba"
    programas = [
        {"id": "otro", "nombre": "Auditoría AWS - Programa de prueba avanzado", "activo": True},
        {"id": "p", "nombre": nombre, "descripcion": "La ficha que eligió el usuario.", "activo": True},
    ]
    api = AsyncMock(return_value={"items": programas})
    monkeypatch.setattr(orientacion, "llamar", api)
    respuesta, _, botones, _, respondida = await decidir(usuario("admin"), "Ver programas")
    assert respondida
    boton = next(b for b in botones if b["etiqueta"] == nombre)
    mensaje = (
        boton["mensaje"] if seleccion == "por botón" else "Explícame el programa AUDITORIA AWS--PROGRAMA DE PRUEBA"
    )
    ficha, _, siguientes, _, respondida = await decidir(
        usuario("admin"), mensaje, [{"emisor": "BOT", "contenido": respuesta, "acciones": botones}]
    )
    assert respondida and "La ficha que eligió el usuario." in ficha
    assert siguientes[-1]["mensaje"] == f"Ver convocatorias de «{nombre}»"


@pytest.mark.asyncio
async def test_boton_selecciona_etiqueta_original_si_dos_programas_se_normalizan_igual(monkeypatch):
    nombre = "Auditoría AWS · Programa de prueba"
    programas = [
        {"id": "otro", "nombre": "Auditoría AWS - Programa de prueba", "descripcion": "Otra ficha.", "activo": True},
        {"id": "p", "nombre": nombre, "descripcion": "Ficha exacta.", "activo": True},
    ]
    monkeypatch.setattr(orientacion, "llamar", AsyncMock(return_value={"items": programas}))
    respuesta, _, botones, _, _ = await decidir(usuario("admin"), "Ver programas")
    boton = next(b for b in botones if b["etiqueta"] == nombre)
    ficha, _, _, _, respondida = await decidir(
        usuario("admin"), boton["mensaje"], [{"emisor": "BOT", "contenido": respuesta, "acciones": botones}]
    )
    assert respondida and "Ficha exacta." in ficha


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("rol", "mensaje", "paso", "ruta"),
    [
        ("admin", "¿Por dónde empiezo?", "revisar los programas registrados", "/admin/programas"),
        ("coordinador", "Acabo de entrar", "gestionar la convocatoria", "/coordinador/programas"),
        ("tutor", "Soy nuevito", "revisa las evidencias pendientes", "/tutor/postulantes"),
        ("postulante", "Es mi primera vez", "revisa tu perfil y el consentimiento", "/postulante/perfil"),
    ],
)
async def test_orienta_a_quien_ingresa_por_primera_vez(monkeypatch, rol, mensaje, paso, ruta):
    n8n = AsyncMock()
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    respuesta, _, opciones, _, respondida = await decidir(usuario(rol), mensaje)
    assert respondida and paso in respuesta
    assert any(b.get("ruta") == ruta for b in opciones)
    n8n.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "mensaje",
    [
        "que me puedes ayudar a hacer?",
        "pero que nomas te puedo pedir?",
        "Hola Alma, dime ¿con qué cosas me podrías ayudar aquí?",
        "Quisiera saber qué otras tareas puedes hacer en SGM",
        "¿Qué tipo de cosas puedo pedirte?",
    ],
)
async def test_responde_a_preguntas_naturales_sobre_capacidades(monkeypatch, mensaje):
    n8n = AsyncMock(return_value=None)
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    respuesta, _, opciones, accion, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and not accion
    assert "«Quiero crear un programa»" in respuesta
    assert "«¿Cómo asigno un coordinador?»" in respuesta
    assert {"Ver programas", "Resumen global del dashboard"} <= {boton["etiqueta"] for boton in opciones}
    n8n.assert_not_awaited()


@pytest.mark.asyncio
async def test_la_repregunta_mantiene_el_contexto_de_ayuda_del_rol():
    actor = usuario("postulante")
    respuesta, _, opciones, _, _ = await decidir(actor, "¿Qué puedes hacer?")
    previa = {"emisor": "BOT", "contenido": respuesta, "acciones": opciones}
    ejemplos, _, _, accion, respondida = await decidir(actor, "¿Y qué más?", [previa])
    assert respondida and not accion
    assert "«¿Cómo me inscribo?»" in ejemplos
    assert "«Quiero subir una evidencia»" in ejemplos
    assert "crear un programa" not in ejemplos
    assert ejemplos != respuesta


@pytest.mark.asyncio
async def test_una_peticion_concreta_sigue_el_flujo_de_la_tarea():
    respuesta, _, _, accion, respondida = await decidir(usuario("admin"), "¿Me puedes ayudar a crear un programa?")
    assert respondida and not accion and "¿Qué nombre quieres ponerle?" in respuesta


@pytest.mark.asyncio
async def test_las_dos_preguntas_seguidas_ofrecen_ejemplos_distintos():
    actor = usuario("admin")
    primera, _, opciones, _, _ = await decidir(actor, "que me puedes ayudar a hacer?")
    anterior = {"emisor": "BOT", "contenido": primera, "acciones": opciones}
    segunda, _, _, accion, respondida = await decidir(actor, "pero que nomas te puedo pedir?", [anterior])
    assert respondida and not accion
    assert "«Quiero crear un programa»" in primera
    assert "«¿Qué reportes hay?»" in segunda
    assert "«Quiero cambiar los roles de un usuario»" in segunda


@pytest.mark.asyncio
@pytest.mark.parametrize("mensaje", ["te puedo poner otro nombre?", "puedo cambiarte el nombre", "como te llamas?"])
async def test_preguntas_sobre_nombre_responden_con_personalidad(mensaje):
    respuesta, _, opciones, accion, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and not accion and "Alma" in respuesta and opciones


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "mensaje", ["Quiero crear un programa", "Ayúdame a hacer un programa", "Necesito crear un programa"]
)
async def test_distintas_formas_de_solicitar_un_programa(mensaje):
    respuesta, _, _, accion, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and not accion and "nombre" in respuesta.lower()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "mensaje", ["Ver programas", "¿Me puedes mostrar los programas?", "Necesito ver los programas"]
)
async def test_distintas_formas_de_pedir_catalogo(monkeypatch, mensaje):
    monkeypatch.setattr(orientacion, "llamar", AsyncMock(return_value={"items": [{"id": "p", "nombre": "Prueba"}]}))
    respuesta, _, opciones, _, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and any(b.get("etiqueta") == "Prueba" for b in opciones)


@pytest.mark.asyncio
@pytest.mark.parametrize("mensaje", ["hoy me siento bien", "estoy feliz", "me encuentro muy contenta"])
async def test_alma_responde_a_sentimientos_positivos(monkeypatch, mensaje):
    n8n = AsyncMock(return_value=None)
    monkeypatch.setattr(routes.n8n, "consultar", n8n)
    texto, _, botones, accion, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and not accion and "me alegra" in texto.lower() and botones
    n8n.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("mensaje", ["me siento triste", "hoy estoy estresado"])
async def test_alma_responde_con_empatia(mensaje):
    texto, _, _, _, respondida = await decidir(usuario("admin"), mensaje)
    assert respondida and "con calma" in texto


@pytest.mark.asyncio
async def test_mensaje_emocional_con_tarea_no_se_desvia(monkeypatch):
    api = AsyncMock(return_value={"items": [{"id": "p", "nombre": "Maestría", "activo": True}]})
    monkeypatch.setattr(orientacion, "llamar", api)
    texto, _, _, accion, respondida = await decidir(usuario("admin"), "Me siento bien, quiero crear un programa")
    assert respondida and not accion and "nombre" in texto.lower()
