# Plantilla FastAPI

No se edita aquí: se copia con `bash scripts/nuevo-servicio.sh <nombre-servicio> fastapi`.

Incluye: `sgm_common.auth` (`current_user`, `require_roles(...)`, `internal_token`), eventos con outbox, inbox y RabbitMQ
(`app/events.py`), errores RFC 7807 (`app/problems.py`, `BusinessError`), `/health`, Alembic con las tablas de eventos,
Dockerfile y una prueba de ejemplo.

Pruebas: `pip install -e ../../packages/py-common -r requirements-dev.txt && pytest`.
