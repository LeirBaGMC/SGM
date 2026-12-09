# CONTEXTO — Todo lo necesario para entender y retomar SGM

> **Empieza aquí.** Si acabas de clonar el repositorio, este documento te dice:
> - qué es SGM;
> - qué funciona y qué falta;
> - cómo levantarlo en local y en AWS;
> - qué reglas de trabajo tiene el equipo;
> - qué se puede mejorar.
>
> Resume y enlaza. Si algo aquí contradice a una fuente de verdad, manda la fuente: contratos en [`contracts/`](../contracts), reglas en [business-rules.md](business-rules.md), plan en [MASTER_PLAN.md](../MASTER_PLAN.md).
>
> Última actualización: **9 de diciembre de 2026**.

**Índice**

1. [Qué es](#1-qué-es)
2. [Estado actual](#2-estado-actual)
3. [Arquitectura en una página](#3-arquitectura-en-una-página)
4. [Mapa del repositorio](#4-mapa-del-repositorio)
5. [Levantarlo en local](#5-levantarlo-en-local)
6. [Infraestructura AWS](#6-infraestructura-aws)
7. [Calidad: pruebas y CI](#7-calidad-pruebas-y-ci)
8. [Equipo y reglas de trabajo](#8-equipo-y-reglas-de-trabajo)
9. [Trampas conocidas](#9-trampas-conocidas)
10. [Limitaciones y deuda técnica](#10-limitaciones-y-deuda-técnica)
11. [Mejoras futuras](#11-mejoras-futuras)
12. [Mapa de toda la documentación](#12-mapa-de-toda-la-documentación)

---

## 1. Qué es

**SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría.** Es un proyecto universitario de la UIDE: la tarea "14. APP Maestrías" de Canvas.

- **Exposición:** jueves 10 de diciembre de 2026.
- **Entrega en Canvas:** hasta el 20 de diciembre de 2026, solo en video MP4.

Acompaña a cada postulante a una maestría durante su curso preparatorio, desde que elige el programa hasta que completa (o no) sus actividades.

**Roles:**

| Rol | Qué hace en SGM |
|---|---|
| Administrador | Usuarios y roles, programas y sus coordinadores, parámetros de riesgo, bitácora, reportes globales |
| Coordinador | Convocatorias, cursos, actividades (certificados y proyectos), asignación de curso y tutor, revisión de evidencias, dashboard y reportes de sus programas |
| Tutor | Ficha de sus postulantes, revisión de evidencias, casos y seguimientos (llamada, correo, WhatsApp, videoconferencia, presencial) |
| Postulante | Perfil y consentimiento LOPDP, elegir programa, inscribirse, subir evidencias y documentos, ver su avance y responder seguimientos |

**Flujo principal:**

1. El administrador crea el programa y le asigna coordinadores.
2. El coordinador crea la convocatoria, el curso y las actividades. Las ponderaciones suman 100.
3. El postulante entra con Microsoft o Google (la cuenta se crea en el primer ingreso), acepta el consentimiento, completa su perfil y elige un programa.
4. El coordinador le asigna curso y tutor, y el postulante se inscribe.
5. El postulante sube evidencias, y el tutor o el coordinador las aprueba o las rechaza con una observación.
6. Se calculan el avance y el semáforo de riesgo, se envían alertas a 15, 10, 5, 3 y 1 días, y el tutor registra seguimientos.
7. El dashboard muestra 8 indicadores y 6 gráficos. Hay 3 reportes (PDF y Excel), y la bitácora y el historial guardan quién hizo qué y cuándo.

**Fuera de alcance:** notas, certificados oficiales, calendario académico y foro.

Cómo se cumple cada parte del enunciado: [architecture/README.md §1](architecture/README.md#1-requisitos-del-enunciado-y-dónde-se-cumplen).

## 2. Estado actual

| Área | Estado | Notas |
|---|---|---|
| academic, evidence, followup, notifications, reports, audit | ✅ Funcionan | Probados en local con bases reales y en AWS real (7-dic) |
| chatbot-service | 🟡 Solo esqueleto | Responde `/health` y tiene base con pgvector y contrato. El asistente con Bedrock no está implementado |
| Frontend de los 4 roles | ✅ | Responsive de 320 a 2560 px, con la marca UIDE |
| Dashboard | ✅ | 8 indicadores y 6 gráficos: riesgo, cumplimiento por curso, postulantes por programa, seguimientos por tutor, actividades completadas y pendientes, cumplimiento de fechas |
| Reportes | ✅ | Individual (PDF), matriz consolidada y trazabilidad (Excel y PDF) |
| Infraestructura AWS | ✅ | Terraform en dos capas. Se despliega en unos 15 min y se destruye sin dejar costos |
| Documentación técnica | ✅ | [architecture/README.md](architecture/README.md) y [evidencias-validacion.md](architecture/evidencias-validacion.md) |

**PRs abiertos el 9 de diciembre** (fusionar antes del tag `demo-v1`):

| PR | Qué agrega |
|---|---|
| [#44](https://github.com/LeirBaGMC/SGM/pull/44) `feature/revision-coordinador` | El coordinador también aprueba y rechaza evidencias de sus programas |
| `feature/seguimiento-trazabilidad` | Ficha del tutor con los datos de contacto del postulante; observaciones y compromisos en el historial; evento `compromiso.actualizado.v1` |

**Pendiente para la entrega:**

- capturas de pantalla del guion de validación, en `docs/evidencias/`;
- el video MP4;
- el aporte de cada integrante.

**AWS el 9 de diciembre:** la capa demo está **destruida**, así que no hay nada cobrando por hora. Quedan solo:

- la capa permanente (Cognito, ECR, SES, Budgets);
- el bucket del estado de Terraform.

Estado por módulo y decisiones recientes: [PROJECT_STATUS.md](../PROJECT_STATUS.md).

## 3. Arquitectura en una página

```
Navegador ──HTTPS──▶ CloudFront ──┬── /        ▶ S3 (React compilado)
     │                            └── /api/*   ▶ EC2: NGINX ▶ 7 microservicios (Docker Compose)
     └──OAuth2 + PKCE──▶ Cognito (Microsoft · Google · cuentas demo)
Microservicios ◀──eventos──▶ RabbitMQ      Cada servicio ▶ su propia base en RDS PostgreSQL 16
evidence ▶ S3 privado       notifications ▶ SES      EventBridge Scheduler ▶ SQS ▶ revisión diaria
```

- **7 microservicios**, cada uno con **su propia base**. Nadie lee la base de otro.
- **Eventos (RabbitMQ)** con outbox (no se pierden), inbox (no se procesan dos veces) y `aggregateVersion` (un evento viejo no pisa uno nuevo). Cada servicio arma **proyecciones** con los datos que necesita de los demás.
- **Seguridad en tres capas:**
  1. menú y rutas por rol;
  2. roles por endpoint (`401`/`403`, denegado por defecto);
  3. alcance de datos: el coordinador ve sus programas, el tutor sus asignados, el postulante lo suyo.
- **Roles:** salen de los grupos de Cognito (`cognito:groups`). Un usuario sin grupo es postulante.
- **Errores:** RFC 7807 con un `code` de negocio.
- **Paginación:** `{ items, page, size, total }`.

| Servicio | Stack | Dueño de |
|---|---|---|
| academic-service | NestJS + Prisma | Usuarios, perfil, consentimiento, programas, convocatorias, cursos, actividades, parámetros, postulaciones, asignaciones, inscripciones, prórrogas |
| evidence-service | NestJS + Prisma | Documentos personales, evidencias con versiones, revisión; archivos en S3/MinIO |
| followup-service | NestJS + Prisma | Avance, semáforo de riesgo, casos, seguimientos, compromisos |
| notifications-service | NestJS + Prisma | Correos (SES/Mailpit), alertas de vencimiento, revisión diaria |
| audit-service | NestJS + Prisma | Bitácora (solo anexado) e historial por postulante |
| reports-service | FastAPI + SQLAlchemy | Dashboard y reportes PDF/Excel |
| chatbot-service | FastAPI | Esqueleto del asistente (RAG con Bedrock: siguiente fase) |

Detalle completo, con diagrama ER, eventos y 10 decisiones técnicas: [architecture/README.md](architecture/README.md).

## 4. Mapa del repositorio

| Carpeta | Contenido |
|---|---|
| `services/<servicio>/` | Cada microservicio, con su `README.md`, Dockerfile, migraciones y pruebas |
| `frontend/` | React 19 + TypeScript + Vite + Tailwind v4. `src/shared/` (auth, API, layout, UI) y `src/modules/<servicio>/` (pantallas). Ver [frontend/README.md](../frontend/README.md) |
| `contracts/openapi/` | Un OpenAPI por servicio: **la API se programa contra esto** |
| `contracts/events/` | JSON Schema de cada evento y quién publica o escucha ([README](../contracts/events/README.md)); ejemplos en `contracts/examples/` |
| `packages/` | `@sgm/auth` (JWT de Cognito, roles), `@sgm/events` (outbox, inbox, RabbitMQ), `py-common` (`sgm_common`, lo mismo para Python) |
| `templates/` | Plantillas para crear un servicio nuevo (`scripts/nuevo-servicio.sh`) |
| `infrastructure/terraform/permanent/` | Cognito, ECR, SES, Budgets. Se aplica una vez y no se destruye |
| `infrastructure/terraform/demo/` | VPC, EC2, RDS, S3, CloudFront, SQS, Scheduler, Secrets Manager. Se crea y destruye en cada demo |
| `infrastructure/terraform/marca/` | Estilo y logo UIDE del Managed Login de Cognito |
| `infrastructure/aws/` | `docker-compose.aws.yml` y la guía de despliegue |
| `infrastructure/nginx/`, `infrastructure/postgres/` | Gateway y scripts de base local |
| `scripts/` | `demo-*.sh` (despliegue), `demo-datos.sh` (datos de la exposición), `tf.sh` (Terraform en Docker), `validar-eventos.py` |
| `docs/` | Ver [§12](#12-mapa-de-toda-la-documentación) |
| `.github/workflows/` | CI (`ci.yml`), Terraform (`terraform.yml`), control de coautoría (`verificar-coautoria.yml`) |

## 5. Levantarlo en local

**Requisitos:** Docker Desktop abierto, Node 22, Git Bash. Python 3.12 solo hace falta para correr pruebas Python fuera de Docker.

```bash
cp .env.example .env                              # cambia las contraseñas de ejemplo
docker compose --profile apps up -d --build       # bases, RabbitMQ, MinIO, Mailpit, 7 servicios y NGINX
docker compose --profile apps ps                  # todos healthy
cd frontend && cp .env.example .env.local && npm install && npm run dev   # http://localhost:5173
```

| Herramienta | Dirección |
|---|---|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:8080/api/v1/<servicio>/... |
| RabbitMQ | http://localhost:15672 |
| MinIO (S3 local) | http://localhost:9001 |
| Mailpit (correos) | http://localhost:8025 |

- **Login:** el login es Cognito real también en local, con el cliente local de la capa permanente. El primer ingreso crea el usuario como postulante, y el administrador cambia su rol en "Usuarios y roles".
- **Credenciales AWS:** academic las necesita para leer Cognito. Compose monta `~/.aws` en solo lectura (`AWS_PROFILE`, `AWS_DIR` en `.env`).
- **Datos de ejemplo:** `bash scripts/demo-datos.sh` crea 6 postulantes en riesgo bajo, medio y alto. Antes deben haber entrado una vez el admin, el coordinador y el tutor.
- **Si un servicio queda `exited`:** `docker compose --profile apps logs --tail 30 <servicio>`.
- **Perfil `ai`:** levanta lo del chatbot. Es opcional.

## 6. Infraestructura AWS

**Región:** `us-east-1`. Terraform corre en Docker (`scripts/tf.sh`), así que no hace falta instalarlo. Las credenciales salen de `aws configure`.

### Capa permanente (`infrastructure/terraform/permanent`)

Ya está aplicada y **no se destruye**.

| Recurso | Para qué |
|---|---|
| Cognito User Pool `us-east-1_ACGYzAbX9` y dominio `sgm-katty-2026` | Login con Microsoft (cuentas personales), Google y cuentas demo; Managed Login con la marca UIDE |
| ECR `sgm/*` | Imágenes Docker de los 7 servicios y NGINX |
| SES | Correo; en sandbox, solo a direcciones verificadas |
| Budgets `sgm-mensual` | Alerta a los 10 USD al mes |

### Capa demo (`infrastructure/terraform/demo`)

Se crea para la exposición y **se destruye** al terminar.

| Recurso | Para qué |
|---|---|
| VPC sin NAT, EC2 t3.medium | Docker Compose con NGINX, los 7 servicios y RabbitMQ. Sin SSH, IMDSv2, administrada por SSM |
| RDS PostgreSQL 16 (db.t4g.micro) | Una base y un usuario por servicio; privada, solo accesible desde la EC2 |
| S3 + CloudFront (OAC) | Frontend y evidencias. Privados y cifrados; CloudFront con cabeceras de seguridad |
| EventBridge Scheduler → SQS | Revisión diaria de las 08:00 (alertas de vencimiento) |
| Secrets Manager, SSM, CloudWatch Logs | Secretos (la EC2 los lee con su rol IAM), despliegue remoto y logs (7 días) |
| IAM | Rol de la EC2 con permisos mínimos: sus imágenes, su bucket, sus secretos, su cola, SES y lectura de Cognito |

**Costo:** unos **0,07 USD por hora** (≈ 1,7 USD por día) mientras la capa demo existe.

**Flujo del día de la exposición** (unos 15 minutos con las imágenes ya en ECR):

```bash
bash scripts/demo-revisar.sh            # solo revisa y avisa de lo que falta
bash scripts/demo-images.sh             # construye y sube imágenes (la víspera)
bash scripts/demo-todo.sh               # demo-up + demo-deploy con una sola confirmación
SOLO=datos bash scripts/demo-deploy.sh  # datos de la exposición
bash scripts/demo-down.sh               # AL TERMINAR: destruye todo y verifica que no quede nada cobrando
```

**Guías:**

- [infrastructure/aws/README.md](../infrastructure/aws/README.md): pasos, qué hay en la EC2 y qué hacer si algo falla.
- [despliegue/dia-de-la-exposicion.md](despliegue/dia-de-la-exposicion.md): el guion del día.
- [despliegue/auditoria-2026-12-07.md](despliegue/auditoria-2026-12-07.md): la auditoría de seguridad.

**Lo que queda en la cuenta, de proyectos anteriores:** los repositorios ECR de `microservicios` y un snapshot de RDS. Se pueden borrar si ya no se necesitan.

## 7. Calidad: pruebas y CI

| Qué | Cómo correrlo |
|---|---|
| Frontend | `cd frontend && npm test` (Vitest), `npm run typecheck`, `npm run build`. Con `TZ=UTC npm test` imitas la CI |
| Servicios NestJS | `npm ci && npm run build:packages && npm test -w services/<servicio>`. Las suites con base de datos necesitan `TEST_DATABASE_URL` y su `compose.test.yml`: ver el README de cada servicio |
| Servicios Python | En Docker: `python:3.12-slim`, `pip install -e "packages/py-common[test]" -r services/<servicio>/requirements-dev.txt`, `ruff check` y `pytest` |
| Contratos | `openapi-spec-validator contracts/openapi/*.yaml` y `python scripts/validar-eventos.py` |
| Terraform | `scripts/tf.sh fmt`, `validate` y `test` |

**CI en GitHub Actions**, en cada PR:

- TypeScript (librerías y servicios);
- frontend (tipos, pruebas, build);
- Python (ruff, pytest);
- contratos y ejemplos de eventos;
- imágenes Docker con Trivy;
- Terraform (fmt, validate, test);
- sintaxis de los scripts;
- `sin-coautor-ia`.

Un PR solo se fusiona con todo en verde.

**Ojo:** las suites con PostgreSQL real de los servicios NestJS **no corren en la CI**, porque necesitan `TEST_DATABASE_URL`. Hay que correrlas en local antes de fusionar un cambio de backend.

Inventario de pruebas y qué regla cubre cada una: [architecture/evidencias-validacion.md](architecture/evidencias-validacion.md).

## 8. Equipo y reglas de trabajo

| Quién | Rol |
|---|---|
| **Katty** (GitHub `LeirBaGMC`) | Dueña del producto: decide, aprueba cambios de contrato, crea y fusiona PRs, prueba y expone |
| **Claude** | Directora técnica: arquitectura, contratos, frontend, infraestructura, revisión ([CLAUDE.md](../CLAUDE.md)) |
| **Codex** | Implementó los servicios backend, cada uno en su rama ([AGENTS.md](../AGENTS.md)) |
| **ChatGPT** | Revisión, QA y documentación |

**Reglas que no se rompen:**

- **Nunca coautoría de IA** en commits ni PRs: sin `Co-Authored-By` ni "Generated with". La CI (`sin-coautor-ia`) lo rechaza.
- **Contratos** (`contracts/`): solo se cambian con aprobación de Katty, y se registran en `PROJECT_STATUS.md`. Los cambios deben ser compatibles: campos opcionales y eventos nuevos, nunca quitar ni cambiar.
- **Sin secretos** en el repositorio ni en el chat. Viven en `.env`, `*.tfvars`, `frontend/.env.local` (todos ignorados) y en Secrets Manager.
- **Nada que cobre en AWS** se crea ni se destruye sin el OK de Katty. Siempre se corre `demo-down.sh` al terminar.
- **Ramas:** `feature/<tema>` → PR → CI en verde → *Squash and merge*. No hay rama `develop`.
- **Idioma:** interfaz y dominio en español (`Postulante`, `evidencia.aprobada.v1`), código técnico en inglés. Las fechas se guardan en UTC y se muestran en `America/Guayaquil`.

## 9. Trampas conocidas

- **IDs de Cognito:** los `sub` no son UUID RFC 4122. Hay que usar `ParseIdPipe` / `ID_REGEX`, nunca `IsUUID` ni `ParseUUIDPipe`.
- **Primer `GET /me`:** ahí se crea el usuario en academic. Sin esa llamada, todo responde 404. El frontend la hace en `AppLayout`.
- **Colas de RabbitMQ:** un evento publicado antes de que exista la cola de un consumidor **se pierde** para ese consumidor. Por eso `demo-remoto.sh` arranca en orden, y por eso, al agregar un consumidor, hay que sumar su cola a `COLAS`.
- **Fechas:**
  - en el frontend, siempre con `src/shared/fechas.ts` (`formatInTimeZone`);
  - `format` de date-fns-tz no convierte de zona y falla en la CI, que corre en UTC.
- **Fin de línea:** `.gitattributes` fuerza LF en `*.sh`, `*.sql` y `Dockerfile`. Si Postgres falla con `bash\r`, borra el volumen `sgm_postgres-data`.
- **Ponderaciones:** se bloquean cuando la convocatoria tiene inscritos (`409 CONVOCATORIA_BLOQUEADA`). Para dar más tiempo, se usa una **prórroga por postulante**.
- **SES sandbox:** `nombre+rol@gmail.com` cuenta como otra identidad, distinta de `nombre@gmail.com`, y cada una debe verificarse.
- **Docker Desktop:** debe estar abierto para usar `tf.sh`, las suites de pruebas y los scripts de demo.
- **Prettier:** no se aplica en la CI y varios archivos tienen líneas largas a propósito. Formatea solo los archivos nuevos, para no generar diffs enormes.

## 10. Limitaciones y deuda técnica

Esto es lo que se puede decir con honestidad si preguntan en la exposición.

| Tema | Estado |
|---|---|
| Chatbot (RAG con Bedrock) | Solo el esqueleto. El servicio, la base y el contrato están listos |
| "Cumplimiento de fechas" del dashboard | No considera prórrogas individuales; el avance y el semáforo sí las consideran |
| CloudFront → EC2 | Viaja por HTTP dentro de AWS, protegido con una cabecera secreta. HTTPS de punta a punta requiere un dominio propio |
| Access token de Cognito | Dura 60 min: revocar un rol puede tardar hasta eso |
| Demo | Sin respaldos y con una sola EC2, a propósito (es desechable) |
| Dependencias | `npm audit`: avisos en la cadena de Prisma CLI y en Zod 3 (ver la auditoría) |
| Pruebas | Las suites con base de datos no corren en la CI; no hay pruebas E2E automatizadas ni de carga |
| Versiones de contrato | Varios OpenAPI siguen en `1.0.0` aunque recibieron cambios compatibles |
| reports | Lee toda la proyección en cada consulta; suficiente para decenas de inscripciones, no para miles |

## 11. Mejoras futuras

Detalle y prioridades: [mejoras-futuras.md](mejoras-futuras.md). En resumen:

1. **Chatbot:** RAG con Bedrock (Titan Embeddings + Nova Micro) sobre las FAQ y el manual, con escalamiento al coordinador.
2. **Producción en AWS:**
   - ECS Fargate o un ASG detrás de un ALB;
   - RDS Multi-AZ con respaldos;
   - Amazon MQ;
   - dominio propio con ACM;
   - WAF.
3. **CI/CD:** publicar imágenes y desplegar desde GitHub Actions con OIDC, y correr las suites con base de datos en la CI.
4. **Seguridad:**
   - access token de 15 min;
   - Zod 4 y Prisma actualizado;
   - SES fuera de sandbox;
   - MFA para admin.
5. **Producto:**
   - prórrogas en "Cumplimiento de fechas";
   - notificaciones dentro de la app;
   - exportar la bitácora;
   - pruebas E2E con Playwright.

## 12. Mapa de toda la documentación

Índice comentado de cada archivo `.md`: [docs/README.md](README.md).

| Si quieres… | Lee |
|---|---|
| Entender el proyecto en 10 minutos | Este documento |
| Ver la arquitectura, los módulos y las decisiones | [architecture/README.md](architecture/README.md) |
| Conocer las reglas exactas (avance, semáforo, permisos, alertas) | [business-rules.md](business-rules.md) |
| Saber qué está hecho y quién lo hizo | [PROJECT_STATUS.md](../PROJECT_STATUS.md) |
| Desplegar en AWS | [infrastructure/aws/README.md](../infrastructure/aws/README.md) |
| Preparar la exposición | [despliegue/dia-de-la-exposicion.md](despliegue/dia-de-la-exposicion.md) |
| Ver qué se puede mejorar | [mejoras-futuras.md](mejoras-futuras.md) |
