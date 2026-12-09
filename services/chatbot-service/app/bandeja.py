from sqlalchemy import text

from .db import engine


async def contar_pendientes() -> int:
    async with engine.connect() as conn:
        return await conn.scalar(text("SELECT count(*) FROM pregunta_pendiente WHERE estado = 'PENDIENTE'")) or 0
