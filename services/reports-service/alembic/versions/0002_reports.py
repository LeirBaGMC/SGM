"""Proyecciones versionadas para reportes."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002_reports"
down_revision = "0001_eventos"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "report_projection",
        sa.Column("kind", sa.Text(), primary_key=True),
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("data", postgresql.JSONB(), nullable=False),
    )


def downgrade():
    op.drop_table("report_projection")
