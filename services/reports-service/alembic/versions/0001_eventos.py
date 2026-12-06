"""Tablas de outbox e inbox que usa sgm_common.events

Revision ID: 0001_eventos
Revises:
"""

from alembic import op
from sgm_common.events import EVENT_TABLES_SQL

revision = "0001_eventos"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    for statement in EVENT_TABLES_SQL:
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS processed_event")
    op.execute("DROP TABLE IF EXISTS outbox_event")
