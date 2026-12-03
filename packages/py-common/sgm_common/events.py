"""Eventos: sobre común, outbox, inbox y RabbitMQ con publisher confirms y ACK manual (MASTER_PLAN §6)."""

from __future__ import annotations

import asyncio
import json
import logging
import random
import re
import uuid
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from datetime import UTC, datetime
from typing import Any, Literal, Protocol

import aio_pika
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text

log = logging.getLogger("sgm.events")
EVENTS_EXCHANGE = "cursos.events"
DEAD_LETTER_EXCHANGE = "cursos.dlx"
_EVENT_TYPE = re.compile(r"^[a-z]+(\.[a-z]+)+\.v[0-9]+$")

EVENT_TABLES_SQL = [
    """CREATE TABLE IF NOT EXISTS outbox_event (
        event_id UUID PRIMARY KEY, event_type TEXT NOT NULL, routing_key TEXT NOT NULL, payload JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), published_at TIMESTAMPTZ,
        attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT)""",
    "CREATE INDEX IF NOT EXISTS outbox_event_pendientes ON outbox_event (created_at) WHERE published_at IS NULL",
    """CREATE TABLE IF NOT EXISTS processed_event (
        event_id UUID PRIMARY KEY, event_type TEXT NOT NULL, processed_at TIMESTAMPTZ NOT NULL DEFAULT now())""",
]


class Envelope(BaseModel):
    eventId: str
    eventType: str
    occurredAt: str
    producer: str
    correlationId: str
    actorId: str
    actorRoles: list[str] = Field(default_factory=list)
    aggregateId: str
    aggregateVersion: int = Field(ge=1)
    schemaVersion: int = Field(ge=1)
    data: dict[str, Any]

    @field_validator("eventType")
    @classmethod
    def _tipo(cls, v: str) -> str:
        if not _EVENT_TYPE.match(v):
            raise ValueError("eventType inválido (formato entidad.accion.v1)")
        return v


def create_event(
    event_type: str,
    producer: str,
    aggregate_id: str,
    aggregate_version: int,
    data: dict[str, Any],
    actor_id: str = "system",
    actor_roles: list[str] | None = None,
    correlation_id: str | None = None,
) -> Envelope:
    return Envelope(
        eventId=str(uuid.uuid4()),
        eventType=event_type,
        occurredAt=datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        producer=producer,
        correlationId=correlation_id or str(uuid.uuid4()),
        actorId=actor_id,
        actorRoles=actor_roles or [],
        aggregateId=aggregate_id,
        aggregateVersion=aggregate_version,
        schemaVersion=1,
        data=data,
    )


def is_newer_version(last_applied: int | None, incoming: int) -> bool:
    """Eventos fuera de orden: se aplica solo si la versión es mayor que la última aplicada de ESA entidad."""
    return last_applied is None or incoming > last_applied


class Conn(Protocol):
    async def execute(self, statement: Any, parameters: Any = None) -> Any: ...


Begin = Callable[[], AbstractAsyncContextManager[Conn]]
"""Abre una transacción: por ejemplo engine.begin de SQLAlchemy async."""


async def add_to_outbox(conn: Conn, event: Envelope) -> None:
    """Llamar con la MISMA conexión/transacción que cambia los datos."""
    await conn.execute(
        text(
            "INSERT INTO outbox_event (event_id, event_type, routing_key, payload) "
            "VALUES (CAST(:id AS uuid), :type, :key, CAST(:payload AS jsonb))"
        ),
        {"id": event.eventId, "type": event.eventType, "key": event.eventType, "payload": event.model_dump_json()},
    )


Handler = Callable[[Envelope, Conn], Awaitable[None]]


async def process_with_inbox(
    raw: bytes | str,
    begin: Begin,
    handler: Handler,
    max_attempts: int = 4,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
) -> Literal["ack", "duplicate", "dead-letter"]:
    """Inbox: registro en processed_event + cambios del handler en la MISMA transacción. Reintentos con backoff."""
    try:
        event = Envelope.model_validate_json(raw)
    except Exception as exc:
        log.error("Mensaje inválido, va a la DLQ: %s", exc)
        return "dead-letter"
    for attempt in range(1, max_attempts + 1):
        try:
            async with begin() as conn:
                result = await conn.execute(
                    text(
                        "INSERT INTO processed_event (event_id, event_type) VALUES (CAST(:id AS uuid), :type) "
                        "ON CONFLICT (event_id) DO NOTHING"
                    ),
                    {"id": event.eventId, "type": event.eventType},
                )
                if result.rowcount == 0:
                    return "duplicate"
                await handler(event, conn)
                return "ack"
        except Exception as exc:
            log.error("Error procesando %s %s (intento %s): %s", event.eventType, event.eventId, attempt, exc)
            if attempt < max_attempts:
                await sleep(4 ** (attempt - 1) + random.random() / 4)
    return "dead-letter"


class Publisher(Protocol):
    async def publish(self, routing_key: str, event: Envelope) -> None: ...


class OutboxRelay:
    """Publica pendientes con FOR UPDATE SKIP LOCKED (varias réplicas no publican lo mismo)."""

    def __init__(self, begin: Begin, publisher: Publisher, interval: float = 1.0, batch_size: int = 50) -> None:
        self.begin, self.publisher, self.interval, self.batch_size = begin, publisher, interval, batch_size
        self._task: asyncio.Task | None = None

    async def tick(self) -> int:
        published = 0
        try:
            async with self.begin() as conn:
                rows = (
                    await conn.execute(
                        text(
                            "SELECT event_id, routing_key, payload FROM outbox_event WHERE published_at IS NULL "
                            f"ORDER BY created_at LIMIT {int(self.batch_size)} FOR UPDATE SKIP LOCKED"
                        )
                    )
                ).all()
                for event_id, routing_key, payload in rows:
                    event = Envelope.model_validate(payload if isinstance(payload, dict) else json.loads(payload))
                    try:
                        await self.publisher.publish(routing_key, event)
                    except Exception as exc:
                        await conn.execute(
                            text(
                                "UPDATE outbox_event SET attempts = attempts + 1, last_error = :e "
                                "WHERE event_id = CAST(:id AS uuid)"
                            ),
                            {"id": str(event_id), "e": str(exc)[:500]},
                        )
                        log.error("No se pudo publicar %s: %s", event_id, exc)
                        break
                    await conn.execute(
                        text(
                            "UPDATE outbox_event SET published_at = now(), attempts = attempts + 1 "
                            "WHERE event_id = CAST(:id AS uuid)"
                        ),
                        {"id": str(event_id)},
                    )
                    published += 1
        except Exception as exc:
            log.error("Fallo del relay de outbox: %s", exc)
        return published

    def start(self) -> None:
        async def loop() -> None:
            while True:
                await self.tick()
                await asyncio.sleep(self.interval)

        self._task = asyncio.create_task(loop())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()


class RabbitBus:
    """Conexión robusta: exchanges y colas duraderos, mensajes persistentes, publisher confirms, ACK manual."""

    def __init__(self, url: str, producer: str) -> None:
        self.url, self.producer = url, producer
        self._connection: aio_pika.abc.AbstractRobustConnection | None = None
        self._exchange: aio_pika.abc.AbstractExchange | None = None

    async def connect(self) -> None:
        self._connection = await aio_pika.connect_robust(self.url, heartbeat=15)
        channel = await self._connection.channel(publisher_confirms=True)
        self._exchange = await channel.declare_exchange(EVENTS_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
        await channel.declare_exchange(DEAD_LETTER_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)

    def is_connected(self) -> bool:
        return bool(self._connection and not self._connection.is_closed)

    async def publish(self, routing_key: str, event: Envelope) -> None:
        assert self._exchange, "RabbitBus.connect() no fue llamado"
        message = aio_pika.Message(
            body=event.model_dump_json().encode(),
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            message_id=event.eventId,
            correlation_id=event.correlationId,
            type=event.eventType,
            app_id=self.producer,
        )
        await self._exchange.publish(message, routing_key=routing_key)  # espera el confirm del broker

    async def subscribe(
        self, queue: str, routing_keys: list[str], begin: Begin, handler: Handler, prefetch: int = 10
    ) -> None:
        assert self._connection, "RabbitBus.connect() no fue llamado"
        channel = await self._connection.channel()
        await channel.set_qos(prefetch_count=prefetch)
        events = await channel.declare_exchange(EVENTS_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
        dlx = await channel.declare_exchange(DEAD_LETTER_EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
        dlq = await channel.declare_queue(f"{queue}.dlq", durable=True)
        await dlq.bind(dlx, routing_key=f"{queue}.dlq")
        q = await channel.declare_queue(
            queue,
            durable=True,
            arguments={"x-dead-letter-exchange": DEAD_LETTER_EXCHANGE, "x-dead-letter-routing-key": f"{queue}.dlq"},
        )
        for key in routing_keys:
            await q.bind(events, routing_key=key)

        async def on_message(message: aio_pika.abc.AbstractIncomingMessage) -> None:
            result = await process_with_inbox(message.body, begin, handler)
            if result == "dead-letter":
                await message.nack(requeue=False)
            else:
                await message.ack()

        await q.consume(on_message, no_ack=False)

    async def close(self) -> None:
        if self._connection:
            await self._connection.close()
