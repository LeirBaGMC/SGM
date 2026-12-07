import httpx
import pytest
from app import parameters as module


@pytest.mark.asyncio
async def test_parameters_cache_and_last_good_value(monkeypatch):
    requests = []

    async def handle(request):
        requests.append(request)
        assert request.headers["X-Internal-Token"] == "reports-test"
        assert request.url.path == "/internal/v1/parametros"
        if len(requests) > 1:
            return httpx.Response(503)
        return httpx.Response(200, json={"items": [{"clave": "HORAS_SEGUIMIENTO_SIN_RESPUESTA", "valor": "48"}]})

    client = httpx.AsyncClient
    monkeypatch.setattr(module.settings, "internal_token", "reports-test")
    monkeypatch.setattr(module.httpx, "AsyncClient", lambda **kw: client(transport=httpx.MockTransport(handle), **kw))
    cache = module.AcademicParameters()
    assert await cache.unanswered_hours() == 48
    assert await cache.unanswered_hours() == 48
    assert len(requests) == 1
    cache.expires = 0
    assert await cache.unanswered_hours() == 48
    assert len(requests) == 2
