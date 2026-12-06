# MASTER_PLAN — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría

> Fuente única de verdad. Solo la directora técnica (Claude) modifica este archivo, con aprobación de Katty.
> Codex y ChatGPT lo leen y lo respetan. Si algo no está aquí, se pregunta antes de inventarlo.
> Versión 1.2 — 2026-12-02. Repo: `LeirBaGMC/SGM`. Exposición: **jueves 10-dic-2026**.

---

## 0. Roles del equipo

| Quién | Rol |
|---|---|
| Katty | Dueña del producto. Decide, ejecuta, valida funcionalmente y expone. |
| Claude | Directora técnica. Arquitectura, contratos, reglas, plantillas, auth, integración, revisión de PRs. |
| Codex | Programa los módulos asignados directamente en el repo, en su rama. |
| ChatGPT | Revisión técnica, QA, documentación, matriz de skills, preparación de la defensa. |

Regla: ninguna IA cambia arquitectura, stack ni contratos por su cuenta.

---

## 1. Alcance

**Dentro:** todo el enunciado de la universidad + chatbot.
- Programas, convocatorias (fechas, cupos, requisitos de aprobación), cursos preparatorios, proyectos/actividades con ponderación y fecha límite, parámetros (plazos máximos).
- Postulante: registro (primer login + perfil), consentimiento LOPDP con versión y revocación, documentos personales, postulación a programa, inscripción en el curso asignado, carga de evidencias, consulta de avance.
- Coordinador: asigna curso y tutor a cada postulante de sus programas. Administrador: crea programas y asigna coordinadores.
- Tutor: aprueba/rechaza evidencias, registra seguimientos, casos y compromisos.
- Correos automáticos y alertas a 15/10/5/3/1 días.
- Semáforo de riesgo Alto/Medio/Bajo con motivos.
- Trazabilidad e historial cronológico. Bitácora de auditoría.
- Dashboard ejecutivo (8 indicadores) y 3 reportes (PDF y Excel).
- Chatbot RAG de preguntas frecuentes con bandeja del coordinador.

**Fuera:** calificaciones/notas, emisión de certificados, calendario académico, foro.

**Prioridad si falta tiempo:** se recorta en este orden → animaciones, modo oscuro, chatbot, observabilidad avanzada. **Nunca** se recorta el Nivel 1 (todo lo funcional del enunciado + despliegue AWS).

---

## 2. Stack (cerrado, no se agregan tecnologías sin aprobación)

| Capa | Tecnología |
|---|---|
| Frontend | React + TypeScript + Vite, Tailwind + shadcn/ui, React Router, TanStack Query, React Hook Form + Zod, Recharts, Sonner, date-fns-tz, react-oidc-context |
| Backend TS (5 servicios) | NestJS + Prisma, class-validator, Pino, Opossum, Swagger, aws-jwt-verify |
| Backend Python (2 servicios) | FastAPI + SQLAlchemy + Alembic, Pydantic, ReportLab, OpenPyXL |
| Base de datos | PostgreSQL 16, una base lógica + usuario por servicio. pgvector en chatbot |
| Mensajería | RabbitMQ (local y en la EC2) |
| Archivos | MinIO (local) / S3 (AWS) |
| Correo | Mailpit (local) / SES (AWS) |
| IA | Ollama + Gemma pequeño (local) / Amazon Bedrock (AWS) |
| Auth | Amazon Cognito (Microsoft + Google + 4 cuentas demo nativas) |
| Gateway | NGINX |
| Infra | Docker Compose, Terraform, GitHub Actions (OIDC) |
| Pruebas | Jest, Supertest, Pytest, Vitest, Playwright, ajv/jsonschema |
| Seguridad | Trivy, ESLint, Prettier, Ruff |

**SDK y drivers aprobados** (no requieren más aprobación):
- TS: `@prisma/client`, `prisma`, `amqplib` + `amqp-connection-manager`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/client-sesv2`, `@aws-sdk/client-sqs`, `@aws-sdk/client-cognito-identity-provider`, `nodemailer` (SMTP a Mailpit), `jose` (solo pruebas), `file-type`, `uuid`.
- Python: `psycopg[binary]`, `pgvector`, `aio-pika`, `boto3`, `PyJWT[crypto]`, `httpx`, `python-multipart`.
- MinIO se usa con el SDK de S3 (`forcePathStyle`), sin librería propia.

**No usamos:** Kubernetes, Istio, Kafka, MongoDB, Redis, Elasticsearch, LangChain, Event Sourcing, Keycloak, Pact.

---

## 3. Arquitectura

```
Usuario ──HTTPS──► CloudFront (xxxx.cloudfront.net)
                     ├── /*       → S3 frontend (privado, OAC) + CloudFront Function (SPA → index.html)
                     └── /api/*   → EC2:80 (HTTP, SG solo prefix list CloudFront + cabecera secreta)
                                     │
                                   NGINX (valida X-Origin-Verify, rate limit, enruta)
                                     │
   academic · evidence · followup · notifications · audit · reports · chatbot
                                     │
                               RabbitMQ (exchange topic "cursos.events")
   RDS PostgreSQL (7 bases) · S3 evidencias · SES · Bedrock · Cognito · Secrets Manager · CloudWatch
   EventBridge Scheduler → SQS "daily-review" → notifications-service lo publica en RabbitMQ
```

- REST para respuestas inmediatas. Eventos para todo lo demás.
- Producción (solo documentada): ECS Fargate, Amazon MQ, ALB + ACM con dominio propio, Multi-AZ. La EC2 única es un punto único de fallo y se declara así.
- El tramo CloudFront→EC2 va por HTTP. **En la demo solo se usan datos ficticios.**

---

## 4. Microservicios y responsabilidades

| Servicio | Stack | Dueño de… | Responsable |
|---|---|---|---|
| `academic-service` | NestJS | Programas, convocatorias, cursos, actividades, ponderaciones, parámetros, perfil del postulante, inscripciones, asignación de tutor, prórrogas, gestión de roles (Cognito groups) | Codex |
| `evidence-service` | NestJS | Documentos personales, evidencias, versiones, aprobación/rechazo | Codex |
| `followup-service` | NestJS | **Avance académico**, semáforo de riesgo, casos, seguimientos, respuestas | Codex (con pruebas de Claude) |
| `notifications-service` | NestJS | Plantillas, envío de correos, alertas por vencimiento, puente SQS→RabbitMQ | Codex |
| `audit-service` | NestJS | Bitácora mínima e historial cronológico | Claude |
| `reports-service` | FastAPI | Proyecciones CQRS, dashboard, 3 reportes PDF/Excel | Codex |
| `chatbot-service` | FastAPI | Base de conocimiento, RAG, preguntas pendientes, FAQ | Codex |

**Propiedad de datos.** Cada servicio solo lee y escribe su propia base. Lo que necesita de otros lo obtiene por eventos (proyección local) o por API interna.

| Dato | Dueño único |
|---|---|
| Ponderaciones, requisitos, inscripción, tutor asignado | academic |
| Evidencias y su estado | evidence |
| Avance % y semáforo | followup |
| Indicadores consolidados | reports |
| Historial | audit |
| Conocimiento del bot | chatbot |

**Ponderaciones y requisitos se bloquean** cuando la convocatoria tiene inscritos. Los cambios de plazo se hacen solo como **prórroga por postulante** (`plazo.prorrogado.v1`).

---

## 5. Convenciones de API

- Ruta pública: `/api/v1/<servicio>/...` (NGINX quita el prefijo y enruta). Swagger en `/api/v1/<servicio>/docs` solo en local.
- Rutas internas: `/internal/v1/...`, **NGINX no las expone**. Solo red interna de Docker.
- IDs UUID. Fechas en UTC ISO-8601. La interfaz muestra `America/Guayaquil`.
- Paginación `?page=1&size=20` → `{ items, page, size, total }`.
- Errores en formato `application/problem+json` (RFC 7807).
- Todas las rutas requieren JWT de Cognito, salvo `/health`.
- Nombres de dominio en español (Postulante, Convocatoria, `evidencia.aprobada.v1`). Código técnico en inglés (controller, repository, service).
- Contratos en `contracts/openapi/<servicio>.yaml`. Se congelan el **jueves 3 de diciembre** a las 23:59. Cambios solo vía Claude, con aumento de versión.

---

## 6. Eventos

**Sobre común** (`contracts/events/envelope.schema.json`):

```json
{
  "eventId": "uuid",
  "eventType": "evidencia.aprobada.v1",
  "occurredAt": "2026-12-02T16:00:00Z",
  "producer": "evidence-service",
  "correlationId": "uuid",
  "actorId": "cognito-sub o 'system'",
  "actorRoles": ["tutor"],
  "aggregateId": "uuid de la entidad que cambió",
  "aggregateVersion": 3,
  "schemaVersion": 1,
  "data": {}
}
```

**Transporte.** Exchange topic `cursos.events`. Routing key = `eventType`. Una cola por consumidor: `<servicio>.<propósito>`. Dead letter exchange `cursos.dlx` con cola `<servicio>.<propósito>.dlq`.

**Garantías.**
- Productor: **Transactional Outbox** (tabla `outbox` en la misma transacción; un relay publica cada 1 s).
- Consumidor: **Inbox** (tabla `processed_events(event_id PK)`). Si el evento ya existe, se ignora.
- Reintentos: 3, con backoff exponencial con jitter (1 s, 4 s, 16 s). Luego a la DLQ.
- Eventos fuera de orden: cada entidad lleva una versión que sube en 1 con cada cambio (`aggregateVersion`). Cada proyección guarda la última versión aplicada **por entidad** y descarta un evento solo si su versión es menor o igual. Nunca se comparan versiones de entidades distintas.
- RabbitMQ (resuelto en `packages/events`, no en cada servicio): publisher confirms, exchange y colas duraderas, mensajes persistentes, ACK manual **después** de confirmar la transacción, registro en `processed_events` **en la misma transacción** que el cambio de datos, relay de outbox con `SELECT ... FOR UPDATE SKIP LOCKED` para que varias réplicas no publiquen lo mismo, volumen persistente para RabbitMQ.
- Entrega real = **al menos una vez + deduplicación**. No prometemos "exactamente una vez".

**Catálogo v1.**

| Productor | Evento |
|---|---|
| academic | `usuario.registrado.v1`, `postulante.registrado.v1`, `inscripcion.creada.v1`, `inscripcion.cancelada.v1`, `tutor.asignado.v1`, `tutor.reasignado.v1`, `convocatoria.publicada.v1`, `curso.actualizado.v1`, `actividad.actualizada.v1`, `plazo.prorrogado.v1`, `programa.coordinadores.actualizados.v1` |
| evidence | `documento.cargado.v1`, `evidencia.cargada.v1`, `evidencia.aprobada.v1`, `evidencia.rechazada.v1` |
| followup | `seguimiento.registrado.v1`, `seguimiento.respondido.v1`, `caso.actualizado.v1`, `avance.actualizado.v1`, `riesgo.cambiado.v1` |
| notifications | `revision.diaria.solicitada.v1`, `correo.enviado.v1`, `correo.fallido.v1` |
| chatbot | `pregunta.pendiente.creada.v1`, `faq.aprobada.v1` |

`audit-service` consume **todos**. Esquema de `data` de cada evento + un ejemplo en `contracts/events/` y `contracts/examples/`.

---

## 7. Seguridad

- Login: Cognito managed login, Authorization Code + PKCE, **también en desarrollo local** (no hay login de desarrollo sin Cognito). Proveedores: Google, Microsoft (OIDC), y 4 cuentas nativas solo para la demo (`admin@demo`, `coordinador@demo`, `tutor@demo`, `postulante@demo`).
- Roles = grupos de Cognito: `admin`, `coordinador`, `tutor`, `postulante`. Usuario sin grupo se trata como `postulante`.
- Las APIs reciben el **Access Token** de Cognito, nunca el ID Token. La librería compartida valida: firma con JWKS, `iss` del User Pool, `exp`, `token_use = access`, `client_id` autorizado, roles en `cognito:groups` y usuario en `sub`.
- Llamadas internas sin usuario (procesos automáticos o servicio a servicio en `/internal/v1/...`): cabecera `X-Internal-Token` con un secreto de Secrets Manager, solo dentro de la red de Docker. Cuando la llamada nace de un usuario, se reenvía además su Access Token.
- Cada servicio valida el JWT con JWKS de Cognito (librería compartida). Solo dentro de las pruebas automatizadas se usan tokens firmados con una llave de prueba; esa llave nunca se acepta en la aplicación en ejecución.
- Autorización por rol **y** por dueño del recurso. Un tutor solo ve postulantes asignados (proyección local alimentada por `tutor.*` e `inscripcion.*`).
- Operaciones sensibles (aprobar evidencia, descargar documento personal): confirmar asignación vigente con `academic` vía `/internal/v1/inscripciones/{id}/tutor`, timeout 2 s, circuit breaker. **Si no se puede verificar, se niega (fail closed).**
- Archivos: buckets privados, validación de tipo real (magic bytes), PDF ≤ 10 MB, proyectos PDF/ZIP ≤ 25 MB. Descarga con URL prefirmada de 5 minutos.
- NGINX: rechaza peticiones sin `X-Origin-Verify` correcto (en AWS), rate limit 20 req/s por IP.
- Secretos: `.env` local (nunca en git, solo `.env.example`), Secrets Manager en AWS. EC2 con rol IAM de mínimo privilegio. Sin llaves de AWS en el código ni en GitHub (OIDC).
- RDS y S3 cifrados en reposo.
- **LOPDP:** consentimiento con finalidad en el registro. El postulante puede descargar sus datos y solicitar eliminación. Retención documentada en `docs/security.md`. Auditoría sin datos personales innecesarios.

---

## 8. Local vs AWS

| Local (`docker compose up -d`) | AWS (`scripts/demo-up.sh`) |
|---|---|
| Vite dev server | S3 privado + CloudFront (OAC + Function SPA) |
| NGINX :8080 | NGINX en EC2 :80 |
| 7 servicios | 7 servicios en la misma EC2 (Compose) |
| PostgreSQL contenedor | RDS PostgreSQL (subred privada) |
| RabbitMQ contenedor | RabbitMQ contenedor en EC2 |
| MinIO | S3 evidencias |
| Mailpit :8025 | SES (sandbox, destinatarios verificados) |
| Ollama (perfil `ai`) | Bedrock |
| Contenedor cron | EventBridge Scheduler → SQS |
| `.env` | Secrets Manager |
| Logs en consola | CloudWatch Logs (driver `awslogs`) |
| Cognito (el mismo) | Cognito |

**Adaptadores.** Toda dependencia externa va detrás de una interfaz con dos implementaciones elegidas por variable de entorno: `StorageProvider` (minio|s3), `MailProvider` (smtp|ses), `LlmProvider` y `EmbeddingProvider` (ollama|bedrock), `SchedulerSource` (cron|sqs).

**Terraform** en `infrastructure/terraform/`:
- `bootstrap/` → bucket de estado (una vez).
- `permanent/` → Cognito user pool, dominio Cognito, proveedores Google y Microsoft, grupos, identidades SES, repos ECR, Budgets. **No se destruye.**
- `demo/` → VPC (EC2 en subred pública, RDS en privadas, **sin NAT**), EC2 + rol IAM, RDS, S3 frontend y evidencias (`force_destroy`), CloudFront, cliente de Cognito (callback = dominio CloudFront), SQS, EventBridge Scheduler, Secrets Manager, CloudWatch. **Se crea antes de exponer y se destruye después.**

**CloudFront, ruta `/api/*`:** cache policy `CachingDisabled`, origin request policy `AllViewerExceptHostHeader` (reenvía `Authorization`), métodos GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE, viewer protocol solo HTTPS, origin protocol HTTP (solo demo), cabecera de origen `X-Origin-Verify`. La EC2 usa un **security group dedicado** solo para la regla de la prefix list de CloudFront (pesa 55 de las 60 reglas por defecto).

Despliegue: GitHub Actions (manual) construye imágenes → Trivy → ECR → SSM Run Command en la EC2 ejecuta `docker compose pull && up -d`. Sin SSH.

**Escalado horizontal en vivo:** servicios sin `container_name` ni puertos publicados. NGINX con `resolver 127.0.0.11 valid=10s` y `proxy_pass` con variable. Demo: `docker compose up -d --scale academic-service=3`.

---

## 9. Ramas y PRs

- `main` protegida: siempre funciona. Solo entra por PR con CI en verde.
- Una rama por módulo: `feature/<modulo>`. Sin rama `develop` (1 persona, 8 días: evita doble merge).
- Commits convencionales (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- Tag `demo-v1` el miércoles 9 al mediodía = código congelado.
- CI por servicio con filtro de rutas: lint, tipos, pruebas, build Docker. Trivy en `main`.

---

## 10. Cronograma

| Día | Claude | Codex | Katty | Listo cuando |
|---|---|---|---|---|
| **Mié 2** | Este plan, reglas, `AGENTS.md` | — | Cuenta AWS: Budgets, Cognito, apps Google y Microsoft, verificar correos SES, acceso Bedrock | Login Microsoft y Google funciona en el managed login de Cognito |
| **Jue 3** | Plantillas NestJS/FastAPI, libs auth y eventos, contratos (se congelan), Compose, NGINX, shell del frontend | Terraform `permanent` + `demo` mínimo | Probar login local | Login en local + despliegue mínimo en AWS responde `/health` |
| **Vie 4** | Pruebas del semáforo y avance (TDD), revisión | `academic` + pantallas | Validar flujos | Coordinador crea convocatoria, postulante se inscribe |
| **Sáb 5** | `audit-service`, revisión | `evidence` + `followup` + pantallas | Validar | Tutor aprueba evidencia, avance sube, semáforo cambia |
| **Dom 6** | Integración, revisión | `notifications` + scheduler + datos demo | Validar + redeploy AWS | Correos y alertas en Mailpit, historial completo |
| **Lun 7** | Integración, revisión | `reports` + dashboard | Validar números | 3 reportes descargan y cuadran |
| **Mar 8** | Integración final en AWS | `chatbot` | Ensayo parcial | Todo funciona en la URL de CloudFront |
| **Mié 9** | Correcciones | Correcciones | **Ensayo completo:** destroy → up → demo. Tag `demo-v1` 12:00 | Lo levanta sola, sin errores |
| **Jue 10** | — | — | Levantar 2 h antes, exponer, `demo-down.sh` | 🎓 |

ChatGPT, en paralelo: revisa PRs críticos, llena `docs/skills-matrix.md` con evidencia real cada día, prepara preguntas de defensa.

---

## 11. Cómo pedirle una tarea a Codex (plantilla)

```
Tarea: <módulo> — <qué hacer>
Lee: MASTER_PLAN.md §<secciones>, docs/business-rules.md §<sección>, contracts/<archivos>.
Rama: feature/<modulo>. Solo puedes modificar: <carpetas>.
Entrega: código, migraciones, Dockerfile (desde la plantilla), endpoints según contrato,
eventos según catálogo, pantallas en frontend/src/modules/<modulo>/, pruebas.
Criterio de aceptación: <lista>.
No cambies contratos, stack ni otras carpetas. No agregues dependencias fuera del §2.
No digas que las pruebas pasan si no las ejecutaste. Actualiza PROJECT_STATUS.md al terminar.
```

---

## 12. Material reutilizado del repo anterior

`Kattysirel/cursos-preparatorios` era la misma app diseñada como monolito FastAPI en Lambda. Se copió a `docs/referencia/` como fuente de requisitos, modelo de datos (V001, V002) y endpoints. `docs/diseno/` (paleta 60/30/10 Coconut Milk, Faded Denim, Lacquer Red y mapa de pantallas) se usa tal cual. `scripts/verificar-sin-coautor-ia.sh` corre en CI.

**Se adoptan** de ese diseño: definiciones de riesgo y aprobación (70 % + obligatorias), flujo postulación → asignación → inscripción, validación de cédula, consentimiento con versión y revocación, seguimiento sin fecha futura.

**No se adoptan:** monolito en Lambda, login de desarrollo sin Cognito, Gemma en EC2 con GPU, respuesta del coordinador por correo con dominio propio, manual versionado del bot, antivirus, rama `develop`. Las evidencias las aprueba solo el tutor (decisión del 02/12/2026).

## 13. Reglas permanentes

1. **Nunca se agrega a ninguna IA como coautora** en commits, PR ni en GitHub. Sin `Co-Authored-By` ni "Generated with". El CI lo verifica con `scripts/verificar-sin-coautor-ia.sh`.
2. Nunca secretos en el repo. El ID de usuario sale siempre del token, nunca del cuerpo de la petición ni del modelo de IA.
3. Responsive de 320 a 2560 px, sin scroll horizontal.
4. Umbrales de riesgo en la tabla `parametro`, nunca fijos en el código.

## 14. Riesgos vigilados

| Riesgo | Acción |
|---|---|
| Microsoft multi-tenant en Cognito falla por validación del `issuer` | **Confirmado el 02/12.** Se usa el tenant de cuentas personales (`9188040d-…`). Las cuentas `@uide.edu.ec` quedan como mejora (segundo proveedor con el tenant de la UIDE) |
| Olvidar el destroy | Budgets + `demo-down.sh` verifica que no queden EC2, RDS, snapshots, IPs elásticas |
| SES sandbox | Verificar correos de la demo hoy |
| Primer despliegue falla | Despliegue mínimo el jueves 3 |
| Límite de uso de Claude Pro | Sesiones de un módulo, `/clear` entre módulos, Codex lleva el volumen |
| Atraso | Se recorta según §1, nunca el Nivel 1 |
