import asyncio

from alembic import context
from app.config import settings
from sqlalchemy.ext.asyncio import create_async_engine

target_metadata = None  # migraciones escritas a mano (op.execute / op.create_table)


def run(connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def main() -> None:
    engine = create_async_engine(settings.database_url)
    async with engine.connect() as conn:
        await conn.run_sync(run)
        await conn.commit()
    await engine.dispose()


asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)
