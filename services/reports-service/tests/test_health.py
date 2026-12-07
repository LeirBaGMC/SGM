from app import main
from fastapi.testclient import TestClient


async def nada(*args, **kwargs):
    return None


async def db_ok():
    return True


def test_health_ok_y_404_problem_json(monkeypatch):
    monkeypatch.setattr(main, "check_db", db_ok)
    monkeypatch.setattr(main.bus, "connect", nada)
    monkeypatch.setattr(main.bus, "close", nada)
    monkeypatch.setattr(main.bus, "subscribe", nada)
    monkeypatch.setattr(main.bus, "is_connected", lambda: True)
    monkeypatch.setattr(main.relay, "start", lambda: None)
    monkeypatch.setattr(main.relay, "stop", nada)
    with TestClient(main.app) as c:
        assert c.get("/health").json() == {"status": "ok", "db": "ok", "rabbit": "ok"}
        r = c.get("/no-existe")
        assert r.status_code == 404 and r.headers["content-type"].startswith("application/problem+json")
