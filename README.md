# SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría

Plataforma web para gestionar, monitorear y dar seguimiento a los cursos preparatorios de postulantes a maestría.

> **¿Primera vez aquí? Empieza por [`docs/CONTEXTO.md`](docs/CONTEXTO.md):** qué es, qué funciona, cómo levantarlo, infraestructura AWS, reglas del equipo y mejoras futuras.

| Documento | Para qué |
|---|---|
| [`docs/CONTEXTO.md`](docs/CONTEXTO.md) | Contexto completo para retomar el proyecto |
| [`docs/README.md`](docs/README.md) | Índice de toda la documentación |
| [`docs/architecture/README.md`](docs/architecture/README.md) | Documentación técnica: arquitectura, módulos, roles, datos, decisiones |
| [`docs/business-rules.md`](docs/business-rules.md) | Reglas de negocio |
| [`PROJECT_STATUS.md`](PROJECT_STATUS.md) | Estado por módulo |
| [`infrastructure/aws/README.md`](infrastructure/aws/README.md) | Despliegue en AWS |
| [`docs/mejoras-futuras.md`](docs/mejoras-futuras.md) | Hoja de ruta |
| [`MASTER_PLAN.md`](MASTER_PLAN.md), [`AGENTS.md`](AGENTS.md), [`CLAUDE.md`](CLAUDE.md) | Plan original e instrucciones para agentes |

## Estructura

| Carpeta | Contenido |
|---|---|
| `services/` | 7 microservicios (NestJS y FastAPI) |
| `frontend/` | React + TypeScript. `src/shared/` común, `src/modules/` por módulo |
| `contracts/` | OpenAPI, AsyncAPI, esquemas y ejemplos de eventos |
| `packages/` | Librerías compartidas: auth y eventos (TypeScript y Python) |
| `templates/` | Plantillas base de servicios |
| `infrastructure/` | NGINX, PostgreSQL, Terraform (capas `permanent` y `demo`) y compose de AWS |
| `scripts/` | Despliegue en AWS (`demo-*.sh`), datos de la exposición, Terraform en Docker (`tf.sh`) |
| `tests/` | Reservada para pruebas E2E y de rendimiento (aún vacía) |
| `docs/` | Contexto, arquitectura, reglas, despliegue, diseño y mejoras ([índice](docs/README.md)) |

## Trabajar en local

Requisitos: Docker Desktop, Node 22 y Python 3.12 (solo para correr pruebas fuera de Docker).

```bash
cp .env.example .env                         # cambia las contraseñas
docker compose up -d                          # PostgreSQL, RabbitMQ, MinIO, Mailpit
docker compose --profile apps up -d --build   # + los 7 servicios y NGINX en http://localhost:8080
cd frontend && cp .env.example .env.local && npm install && npm run dev   # http://localhost:5173
```

| Herramienta | Dirección |
|---|---|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:8080/api/v1/<servicio>/... |
| RabbitMQ | http://localhost:15672 |
| MinIO | http://localhost:9001 |
| Mailpit (correos) | http://localhost:8025 |

Pruebas: `npm ci && npm run build:packages && npm test -w @sgm/<servicio>` (NestJS) o `pip install -e "packages/py-common[test]" -r services/<servicio>/requirements-dev.txt && cd services/<servicio> && pytest` (FastAPI).

## AWS

Despliegue completo en unos 15 minutos y destrucción sin dejar costos: ver [`infrastructure/aws/README.md`](infrastructure/aws/README.md).
**Siempre corre `bash scripts/demo-down.sh` al terminar.**
