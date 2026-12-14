from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from app import bandeja, routes
from app.problems import BusinessError
from sgm_common.auth import AuthUser

PROPIO = "03616783-5eea-4bed-9c27-e818c576d1a5"
AJENO = "df00683b-aac0-4304-9daa-759db2b50537"
COORDINADOR = AuthUser(sub="coord", username="coord", roles=("coordinador",), access_token="test")


@pytest.mark.asyncio
async def test_verifica_asignacion_incluso_si_academic_devuelve_programas_ajenos(monkeypatch):
    mock = AsyncMock(
        return_value={
            "total": 2,
            "items": [
                {"id": PROPIO, "coordinadores": [{"id": "coord"}]},
                {"id": AJENO, "coordinadores": [{"id": "otra-persona"}]},
            ],
        }
    )
    monkeypatch.setattr(bandeja, "llamar", mock)
    assert await bandeja.programas_del_usuario(COORDINADOR) == {PROPIO}
    mock.assert_awaited_once_with(COORDINADOR, "academic", "GET", "/programas", {"page": 1, "size": 100})


@pytest.mark.asyncio
async def test_bandeja_bloquea_detalle_respuesta_y_descarte_de_programa_ajeno(monkeypatch):
    @asynccontextmanager
    async def conexion():
        yield None

    monkeypatch.setattr(routes, "engine", SimpleNamespace(connect=conexion, begin=conexion))
    monkeypatch.setattr(routes, "programas_del_usuario", AsyncMock(return_value={PROPIO}))
    monkeypatch.setattr(routes, "cargar_pendiente", AsyncMock(return_value=SimpleNamespace(programa_id=AJENO)))
    for operacion, argumentos in [
        (routes.bandeja_una, ("pregunta", COORDINADOR)),
        (
            routes.bandeja_responder,
            ("pregunta", routes.ResponderPregunta(respuesta="Respuesta de prueba", categoria="OTROS"), COORDINADOR),
        ),
        (routes.bandeja_descartar, ("pregunta", routes.DescartarPregunta(), COORDINADOR)),
    ]:
        with pytest.raises(BusinessError) as error:
            await operacion(*argumentos)
        assert (error.value.status_code, error.value.code) == (403, "PROGRAMA_NO_ASIGNADO")

    with pytest.raises(BusinessError) as error:
        await routes.bandeja(COORDINADOR, programaId=AJENO)
    assert error.value.status_code == 403


@pytest.mark.asyncio
async def test_bandeja_sin_asignaciones_devuelve_pagina_vacia(monkeypatch):
    monkeypatch.setattr(routes, "programas_del_usuario", AsyncMock(return_value=set()))
    assert (await routes.bandeja(COORDINADOR))["items"] == []
