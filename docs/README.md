# Documentación de SGM — índice

Si es tu primera vez en el proyecto, lee en este orden:

1. **[CONTEXTO.md](CONTEXTO.md)**: qué es, qué funciona, cómo levantarlo y las reglas del equipo (10 minutos).
2. **[architecture/README.md](architecture/README.md)**: arquitectura, módulos, roles, datos, eventos y decisiones.
3. **[business-rules.md](business-rules.md)**: las reglas exactas del negocio.
4. El `README.md` del servicio o de la carpeta en la que vayas a trabajar.

## Proyecto y estado

| Archivo | Para qué sirve |
|---|---|
| [../README.md](../README.md) | Portada del repositorio: estructura y arranque rápido |
| [CONTEXTO.md](CONTEXTO.md) | Contexto completo para retomar el proyecto |
| [../PROJECT_STATUS.md](../PROJECT_STATUS.md) | Estado por módulo, errores conocidos y decisiones recientes |
| [../MASTER_PLAN.md](../MASTER_PLAN.md) | Plan original: alcance, stack cerrado, arquitectura, convenciones de API y eventos, seguridad, cronograma y riesgos |
| [mejoras-futuras.md](mejoras-futuras.md) | Hoja de ruta después de la exposición, con prioridad y esfuerzo |

## Arquitectura y reglas

| Archivo | Para qué sirve |
|---|---|
| [architecture/README.md](architecture/README.md) | Documentación técnica de la entrega: requisitos → módulos, diagramas, roles, modelo de datos, eventos, 10 decisiones, seguridad |
| [architecture/evidencias-validacion.md](architecture/evidencias-validacion.md) | Pruebas por módulo, reglas y permisos validados, integración en AWS y guion de validación manual |
| [business-rules.md](business-rules.md) | Avance, semáforo, postulación, evidencias, seguimientos, notificaciones, permisos, auditoría, dashboard y casos de prueba obligatorios |
| [../contracts/events/README.md](../contracts/events/README.md) | Catálogo de eventos: quién publica y quién escucha |
| `../contracts/openapi/*.yaml` | Contrato de la API de cada servicio |

## Despliegue e infraestructura

| Archivo | Para qué sirve |
|---|---|
| [../infrastructure/aws/README.md](../infrastructure/aws/README.md) | Cómo desplegar en AWS paso a paso, qué hay en la EC2, costos y qué hacer si algo falla |
| [despliegue/dia-de-la-exposicion.md](despliegue/dia-de-la-exposicion.md) | Guion del día de la exposición, con tiempos |
| [despliegue/auditoria-2026-12-07.md](despliegue/auditoria-2026-12-07.md) | Auditoría de seguridad y despliegue, y limitaciones aceptadas |
| [../infrastructure/terraform/permanent/README.md](../infrastructure/terraform/permanent/README.md) | Capa permanente: Cognito, SES, ECR, Budgets |
| [../infrastructure/terraform/demo/README.md](../infrastructure/terraform/demo/README.md) | Capa demo: red, EC2, RDS, S3, CloudFront, SQS, secretos |

## Servicios y frontend

| Archivo | Para qué sirve |
|---|---|
| [../frontend/README.md](../frontend/README.md) | Cómo correr el frontend, su estructura y cómo agregar una pantalla |
| `../services/<servicio>/README.md` | Qué hace cada servicio y cómo correr sus pruebas (con la base de datos de prueba) |
| `../templates/*/README.md` | Plantillas para crear un servicio nuevo |

## Diseño

| Archivo | Para qué sirve |
|---|---|
| [diseno/mapa-pantallas.md](diseno/mapa-pantallas.md) | Pantallas por rol, rutas y reglas responsive (viene del diseño anterior; los endpoints vigentes están en `contracts/`) |
| [diseno/tokens.md](diseno/tokens.md) | Tokens de diseño. Los colores vigentes son los de la marca UIDE, en `frontend/src/index.css` |

## Referencia histórica

[referencia/](referencia/README.md) guarda la especificación, los requerimientos, el modelo de datos y las decisiones del **diseño anterior** (un monolito FastAPI). Se conservan como fuente de requisitos. **Si contradicen lo actual, manda lo actual:** contratos, reglas de negocio y este índice.

## Para agentes de IA

| Archivo | Para quién |
|---|---|
| [../CLAUDE.md](../CLAUDE.md) | Claude (directora técnica): rol, regla de commits, checklist de revisión |
| [../AGENTS.md](../AGENTS.md) | Codex: reglas, carpetas permitidas, definición de terminado |
