"""Botones en los mensajes y acciones pendientes de confirmación.

Revision ID: 0003_acciones
Revises: 0002_chatbot
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003_acciones"
down_revision = "0002_chatbot"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("mensaje", sa.Column("acciones", postgresql.JSONB(), nullable=False, server_default="[]"))
    op.create_table(
        "accion_pendiente",
        sa.Column("id", postgresql.UUID(as_uuid=False), primary_key=True),
        sa.Column("usuario_id", sa.Text(), nullable=False, index=True),
        sa.Column("conversacion_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("tipo", sa.Text(), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("resumen", sa.Text(), nullable=False),
        sa.Column("estado", sa.Text(), nullable=False, server_default="PENDIENTE"),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("expira_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resuelta_en", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("accion_pendiente")
    op.drop_column("mensaje", "acciones")
