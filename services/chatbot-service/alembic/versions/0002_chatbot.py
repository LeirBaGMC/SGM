"""FAQ, conversaciones, mensajes y bandeja de preguntas pendientes.

Revision ID: 0002_chatbot
Revises: 0001_eventos
"""

import uuid

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002_chatbot"
down_revision = "0001_eventos"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=False)
AHORA = sa.text("now()")
SISTEMA = "00000000-0000-0000-0000-000000000000"

# FAQ iniciales para que el bot tenga base desde el primer arranque.
FAQ_INICIALES = [
    (
        "ADMISION",
        "¿Cómo me inscribo en un curso preparatorio?",
        "Inicia sesión, completa tu perfil y acepta el consentimiento de datos. Luego entra a 'Inscripción', "
        "elige el programa de maestría y la convocatoria abierta. El coordinador te asignará el curso y un tutor.",
    ),
    (
        "DOCUMENTOS",
        "¿Qué documentos debo subir?",
        "En 'Mis documentos' sube tu cédula o pasaporte y tu título de tercer nivel. Los formatos aceptados son "
        "PDF, JPG y PNG.",
    ),
    (
        "CURSOS",
        "¿Cómo entrego las evidencias de una actividad?",
        "Entra a 'Mis actividades', abre la actividad y carga el archivo de evidencia antes de la fecha límite. "
        "Tu tutor la revisará y la aprobará o te pedirá correcciones.",
    ),
    (
        "PLAZOS",
        "¿Qué pasa si no alcanzo a entregar a tiempo una actividad?",
        "Comunícate con tu tutor. Solo el coordinador puede otorgar una prórroga individual de plazo.",
    ),
    (
        "CURSOS",
        "¿Cómo veo mi avance en el curso?",
        "En 'Mi avance' ves el porcentaje cumplido, las actividades pendientes y los mensajes de tu tutor.",
    ),
    (
        "CUENTA_PLATAFORMA",
        "¿Cómo inicio sesión en la plataforma?",
        "Usa tu cuenta institucional de Microsoft o tu cuenta de Google desde la página de inicio de sesión.",
    ),
]


def upgrade() -> None:
    faq = op.create_table(
        "faq",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("categoria", sa.Text(), nullable=False),
        sa.Column("programa_id", UUID, nullable=True),
        sa.Column("pregunta", sa.Text(), nullable=False),
        sa.Column("respuesta", sa.Text(), nullable=False),
        sa.Column("publicada", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("origen", sa.Text(), nullable=False, server_default="MANUAL"),
        sa.Column("creado_por", UUID, nullable=False),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
    )
    op.create_table(
        "conversacion",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("usuario_id", sa.Text(), nullable=False, index=True),
        sa.Column("iniciada_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
        sa.Column("ultimo_mensaje_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
        sa.Column("resumen", sa.Text(), nullable=True),
    )
    op.create_table(
        "mensaje",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("conversacion_id", UUID, sa.ForeignKey("conversacion.id", ondelete="CASCADE"), index=True),
        sa.Column("emisor", sa.Text(), nullable=False),
        sa.Column("contenido", sa.Text(), nullable=False),
        sa.Column("fuentes", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("creado_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
    )
    op.create_table(
        "pregunta_pendiente",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("numero", sa.BigInteger(), sa.Identity(), nullable=False, unique=True),
        sa.Column("pregunta", sa.Text(), nullable=False),
        sa.Column("normalizada", sa.Text(), nullable=False, index=True),
        sa.Column("veces_preguntada", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("programa_id", UUID, nullable=True),
        sa.Column("usuario_id", sa.Text(), nullable=False),
        sa.Column("estado", sa.Text(), nullable=False, server_default="PENDIENTE"),
        sa.Column("respuesta", sa.Text(), nullable=True),
        sa.Column("motivo_descarte", sa.Text(), nullable=True),
        sa.Column("faq_generada_id", UUID, nullable=True),
        sa.Column("creada_en", sa.DateTime(timezone=True), nullable=False, server_default=AHORA),
        sa.Column("respondida_en", sa.DateTime(timezone=True), nullable=True),
        sa.Column("respondida_por", sa.Text(), nullable=True),
    )
    op.bulk_insert(
        faq,
        [
            {
                "id": str(uuid.uuid4()),
                "categoria": c,
                "pregunta": p,
                "respuesta": r,
                "publicada": True,
                "origen": "MANUAL",
                "creado_por": SISTEMA,
            }
            for c, p, r in FAQ_INICIALES
        ],
    )


def downgrade() -> None:
    op.drop_table("pregunta_pendiente")
    op.drop_table("mensaje")
    op.drop_table("conversacion")
    op.drop_table("faq")
