"""Publicar: `await publish(conn, ...)` dentro de `async with engine.begin() as conn:`.
Consumir: `await bus.subscribe(f"{settings.service_name}.<proposito>", [...], engine.begin, handler)` en el lifespan."""

from sgm_common.events import OutboxRelay, RabbitBus, add_to_outbox, create_event

from .config import settings
from .db import engine

bus = RabbitBus(settings.rabbitmq_url, settings.service_name)
relay = OutboxRelay(engine.begin, bus)


async def publish(
    conn,
    event_type: str,
    aggregate_id: str,
    aggregate_version: int,
    data: dict,
    actor_id: str = "system",
    actor_roles: list[str] | None = None,
) -> None:
    await add_to_outbox(
        conn,
        create_event(event_type, settings.service_name, aggregate_id, aggregate_version, data, actor_id, actor_roles),
    )
