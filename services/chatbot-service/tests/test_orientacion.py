from unittest.mock import AsyncMock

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
            {"items": [{"id": "p", "nombre": "Analítica", "descripcion": "Datos y decisión.", "activo": True}]},
            {"items": [{"id": "p", "nombre": "Analítica", "descripcion": "Datos y decisión.", "activo": True}]},
            {"items": [{"id": "p", "nombre": "Analítica", "descripcion": "Datos y decisión.", "activo": True}]},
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
    assert respondida and botones[0]["etiqueta"] == "Analítica"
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

