# AGENTS.md — Instrucciones para Codex

Proyecto: Sistema de Gestión de Cursos Preparatorios para Programas de Maestría. Exposición: 10-dic-2026.

## Antes de empezar cualquier tarea
1. Lee **solo** las secciones de `MASTER_PLAN.md` y `docs/business-rules.md` que indica la tarea.
2. Lee `PROJECT_STATUS.md` para saber qué existe y qué está roto.
3. Trabaja en la rama `feature/<modulo>` indicada.

## Reglas
- Modifica **solo** las carpetas que indica la tarea. Normalmente: `services/<tu-servicio>/` y `frontend/src/modules/<tu-modulo>/`.
- **No modifiques** `contracts/`, `packages/`, `frontend/src/shared/`, `infrastructure/nginx/`, `MASTER_PLAN.md`, `docs/business-rules.md`. Si necesitas un cambio ahí, escríbelo en `PROJECT_STATUS.md` → "Solicitudes a la directora" y detente en esa parte.
- Tu servicio **ya existe** en `services/<servicio>/`, creado desde la plantilla (health, auth, eventos, errores, Dockerfile, migración de eventos). No lo vuelvas a generar ni cambies su estructura base. Los modelos van debajo de la línea marcada en `prisma/schema.prisma` (NestJS) o en una migración nueva de Alembic (FastAPI).
- Antes de programar, lee `contracts/openapi/<servicio>.yaml` y `contracts/events/README.md` (quién publica y quién escucha cada evento).
- Usa los paquetes compartidos `packages/auth` y `packages/events` (TS) o `packages/py-common` (Python). No reimplementes validación de JWT, outbox ni inbox.
- Respeta exactamente los contratos de `contracts/openapi/` y `contracts/events/`.
- No agregues dependencias fuera de `MASTER_PLAN.md §2` (stack y lista de SDK aprobados) sin aprobación.
- Cada servicio usa solo su base de datos. Nada de consultas a la base de otro servicio.
- Toda dependencia externa (archivos, correo, LLM, scheduler) va por su adaptador (`MASTER_PLAN.md §8`).
- Nada de secretos en el código. Nuevas variables → `.env.example` con valor de ejemplo.
- Interfaz 100 % en español. Fechas guardadas en UTC, mostradas en `America/Guayaquil`.
- No uses `container_name` ni publiques puertos de microservicios en `docker-compose.yml`.

## Definición de terminado
- [ ] Endpoints según contrato, con validación y errores `problem+json`.
- [ ] Autorización por rol y por dueño del recurso.
- [ ] Eventos publicados vía outbox y consumidos con inbox.
- [ ] Migraciones y datos semilla del módulo.
- [ ] Si el módulo tiene interfaz de usuario: pantallas funcionando con los componentes de `frontend/src/shared/`.
- [ ] Pruebas unitarias y de integración **ejecutadas y en verde**. Nunca digas que pasan si no las corriste.
- [ ] `docker compose up` levanta el módulo sin errores.
- [ ] `PROJECT_STATUS.md` actualizado **solo en la fila de tu tarea** (y errores o solicitudes nuevas): qué hiciste, cómo probarlo, limitaciones reales.
- [ ] PR hacia `main` con descripción breve y CI en verde.

## Commits
- **Nunca** agregues a una IA como coautora: sin `Co-Authored-By` ni "Generated with" en commits ni en PR.

## Estilo
- TypeScript estricto, ESLint + Prettier. Python con Ruff y tipado.
- Commits convencionales (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- Dominio en español (`Postulante`, `evidencia.aprobada.v1`), código técnico en inglés.
