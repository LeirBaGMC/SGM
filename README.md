# SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría

Plataforma web para gestionar, monitorear y dar seguimiento a los cursos preparatorios de postulantes a maestría.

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
