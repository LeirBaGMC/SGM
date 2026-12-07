# SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría

Plataforma web para gestionar, monitorear y dar seguimiento a los cursos preparatorios de postulantes a maestría.

- **Contexto completo para retomar el proyecto: [`docs/CONTEXTO.md`](docs/CONTEXTO.md)**
- Plan y decisiones: [`MASTER_PLAN.md`](MASTER_PLAN.md)
- Reglas de negocio: [`docs/business-rules.md`](docs/business-rules.md)
- Estado del proyecto: [`PROJECT_STATUS.md`](PROJECT_STATUS.md)
- Instrucciones para agentes: [`AGENTS.md`](AGENTS.md), [`CLAUDE.md`](CLAUDE.md)

## Estructura

| Carpeta | Contenido |
|---|---|
| `services/` | 7 microservicios (NestJS y FastAPI) |
| `frontend/` | React + TypeScript. `src/shared/` común, `src/modules/` por módulo |
| `contracts/` | OpenAPI, AsyncAPI, esquemas y ejemplos de eventos |
| `packages/` | Librerías compartidas (auth, eventos) |
| `templates/` | Plantillas base de servicios |
| `infrastructure/` | NGINX, PostgreSQL, RabbitMQ, Terraform |
| `scripts/` | Automatización (demo-up, demo-down, seed) |
| `tests/` | Pruebas E2E y de rendimiento |
| `docs/` | Arquitectura, ADR, reglas, matriz de skills |

## Trabajar en local

Requisitos: Docker Desktop, Node 22 y Python 3.12 (solo para correr pruebas fuera de Docker).

```bash
cp .env.example .env                         # cambia las contraseñas
docker compose up -d                          # PostgreSQL, RabbitMQ, MinIO, Mailpit
docker compose --profile apps up -d --build   # + los 7 servicios y NGINX en http://localhost:8080
```

| Herramienta | Dirección |
|---|---|
| API Gateway | http://localhost:8080/api/v1/<servicio>/... |
| RabbitMQ | http://localhost:15672 |
| MinIO | http://localhost:9001 |
| Mailpit (correos) | http://localhost:8025 |

Pruebas: `npm ci && npm run build:packages && npm test -w @sgm/<servicio>` (NestJS) o `pip install -e "packages/py-common[test]" -r services/<servicio>/requirements-dev.txt && cd services/<servicio> && pytest` (FastAPI).
