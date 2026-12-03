import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from sqlalchemy import text

from . import problems
from .config import settings
from .db import engine
from .events import bus, relay

logging.basicConfig(
    level=logging.INFO, format='{"time":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","msg":"%(message)s"}'
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await bus.connect()
    relay.start()
    # Aquí se registran las suscripciones: await bus.subscribe(...)
    yield
    await relay.stop()
    await bus.close()
    await engine.dispose()


docs = None if settings.environment == "production" else "/docs"
app = FastAPI(
    title=settings.service_name,
    lifespan=lifespan,
    docs_url=docs,
    redoc_url=None,
    description=f"Contrato vigente: contracts/openapi/{settings.service_name}.yaml",
)
problems.install(app)


async def check_db() -> bool:
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


@app.get("/health")
async def health(response: Response) -> dict:
    db = "ok" if await check_db() else "error"
    rabbit = "ok" if bus.is_connected() else "error"
    if db != "ok" or rabbit != "ok":
        response.status_code = 503
        response.media_type = "application/problem+json"
        return {
            "type": "about:blank",
            "title": "Servicio no disponible",
            "status": 503,
            "detail": f"db={db} rabbit={rabbit}",
            "instance": "/health",
        }
    return {"status": "ok", "db": db, "rabbit": rabbit}


# Aquí se incluyen los routers del dominio: app.include_router(...)
