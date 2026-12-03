from contextlib import asynccontextmanager

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sgm_common.auth import AuthUser, current_user, get_verifier, internal_token, require_roles, roles_from_groups
from sgm_common.events import Envelope, add_to_outbox, create_event, is_newer_version, process_with_inbox
from sgm_common.testing import TestAuth


# ---------- auth ----------
@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("INTERNAL_TOKEN", "secreto-interno")
    auth = TestAuth()
    app = FastAPI()

    @app.get("/me")
    def me(u: AuthUser = Depends(current_user)):
        return {"sub": u.sub, "roles": list(u.roles)}

    @app.get("/tutor")
    def tutor(u: AuthUser = Depends(require_roles("tutor"))):
        return {"ok": True}

    @app.get("/internal/v1/x", dependencies=[Depends(internal_token)])
    def interno():
        return {"ok": True}

    app.dependency_overrides[get_verifier] = lambda: auth
    return TestClient(app), auth


def test_sin_token_401(client):
    c, _ = client
    assert c.get("/me").status_code == 401


def test_token_valido(client):
    c, auth = client
    r = c.get("/me", headers={"Authorization": f"Bearer {auth.token('u-1', ['tutor'])}"})
    assert r.json() == {"sub": "u-1", "roles": ["tutor"]}


@pytest.mark.parametrize("kwargs", [{"token_use": "id"}, {"client_id": "otro"}, {"expires_in": -60}])
def test_tokens_invalidos(client, kwargs):
    c, auth = client
    assert c.get("/me", headers={"Authorization": f"Bearer {auth.token('u-1', **kwargs)}"}).status_code == 401


def test_rol_insuficiente_403(client):
    c, auth = client
    assert c.get("/tutor", headers={"Authorization": f"Bearer {auth.token('u-2', ['postulante'])}"}).status_code == 403


def test_token_interno(client):
    c, _ = client
    assert c.get("/internal/v1/x").status_code == 401
    assert c.get("/internal/v1/x", headers={"X-Internal-Token": "malo"}).status_code == 401
    assert c.get("/internal/v1/x", headers={"X-Internal-Token": "secreto-interno"}).status_code == 200


def test_roles_por_defecto():
    assert roles_from_groups(None) == ("postulante",)
    assert roles_from_groups(["tutor", "raro"]) == ("tutor",)


# ---------- eventos ----------
class FakeResult:
    def __init__(self, rowcount):
        self.rowcount = rowcount


class FakeDb:
    def __init__(self):
        self.processed, self.changes, self.outbox = set(), [], []

    @asynccontextmanager
    async def begin(self):
        tx = FakeConn(self)
        yield tx  # si el bloque lanza, no se confirma nada
        self.processed |= tx.processed
        self.changes += tx.changes
        self.outbox += tx.outbox


class FakeConn:
    def __init__(self, db):
        self.db, self.processed, self.changes, self.outbox = db, set(), [], []

    async def execute(self, statement, params=None):
        sql = str(statement)
        if sql.startswith("INSERT INTO processed_event"):
            if params["id"] in self.db.processed or params["id"] in self.processed:
                return FakeResult(0)
            self.processed.add(params["id"])
            return FakeResult(1)
        if sql.startswith("INSERT INTO outbox_event"):
            self.outbox.append(params)
            return FakeResult(1)
        if sql == "CHANGE":
            self.changes.append(params)
            return FakeResult(1)
        raise AssertionError(sql)


async def sin_espera(_):
    return None


def evento(v=1):
    return create_event("evidencia.aprobada.v1", "evidence-service", "e1", v, {"evidenciaId": "e1"})


def test_sobre_y_versiones():
    e = evento()
    assert Envelope.model_validate_json(e.model_dump_json()) == e
    with pytest.raises(ValidationError):
        create_event("sin.version", "x", "a", 1, {})
    assert is_newer_version(None, 1) and is_newer_version(2, 3)
    assert not is_newer_version(3, 3) and not is_newer_version(3, 2)


async def test_inbox_idempotente():
    db, e = FakeDb(), evento()

    async def handler(ev, conn):
        await conn.execute("CHANGE", "avance+1")

    assert await process_with_inbox(e.model_dump_json(), db.begin, handler, sleep=sin_espera) == "ack"
    assert await process_with_inbox(e.model_dump_json(), db.begin, handler, sleep=sin_espera) == "duplicate"
    assert db.changes == ["avance+1"]


async def test_inbox_reintenta_y_dlq():
    db = FakeDb()
    llamadas = []

    async def falla(ev, conn):
        llamadas.append(1)
        await conn.execute("CHANGE", "x")
        raise RuntimeError("falla")

    assert (
        await process_with_inbox(evento().model_dump_json(), db.begin, falla, max_attempts=3, sleep=sin_espera)
        == "dead-letter"
    )
    assert len(llamadas) == 3 and db.changes == [] and db.processed == set()
    assert await process_with_inbox(b"no-json", db.begin, falla, sleep=sin_espera) == "dead-letter"


async def test_outbox():
    db = FakeDb()
    async with db.begin() as conn:
        await add_to_outbox(conn, evento())
    assert db.outbox[0]["type"] == "evidencia.aprobada.v1"
