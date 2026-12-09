# Documentación técnica — SGM

**SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría (UIDE).**
Este documento es la referencia de arquitectura para la entrega "14. APP Maestrías". Cubre
la arquitectura, los módulos, los roles, el modelo de datos y las principales decisiones técnicas.

Las fuentes de verdad son:

- reglas de negocio: [business-rules.md](../business-rules.md);
- contratos de API: [contracts/openapi](../../contracts/openapi);
- contratos de eventos: [contracts/events](../../contracts/events);
- despliegue en AWS: [infrastructure/aws/README.md](../../infrastructure/aws/README.md);
- pruebas: [evidencias-validacion.md](evidencias-validacion.md).

## 1. Requisitos del enunciado y dónde se cumplen

| Parte del enunciado | Módulo | Pantallas principales |
|---|---|---|
| 1. Usuarios, roles, programas, convocatorias y cursos | academic-service + Cognito | Usuarios y roles, Programas, Mis programas → Convocatorias → Cursos → Actividades, Parámetros |
| 2. Registro, perfil y carga de evidencias | academic-service, evidence-service | Perfil y consentimiento, Inscripción, Mis actividades, Mis documentos, Evidencias por revisar |
| 3. Seguimiento individual e historial | followup-service, audit-service | Mis postulantes → Ficha, Seguimientos, Historial del postulante, Bitácora |
| 4. Notificaciones, alertas y semáforo de riesgo | notifications-service, followup-service | Semáforo en ficha, dashboard y listas; correos por SES |
| 5. Dashboard e indicadores | reports-service | Dashboard (8 indicadores y 6 gráficos) |
| 6. Reportes PDF y Excel | reports-service | Reportes, Ficha del postulante, Mi avance |
| 7. Integración, seguridad y validación | Todos (eventos, `@sgm/auth`, NGINX, CI) | — |

## 2. Arquitectura

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS| CF[CloudFront]
  CF -->|/| S3F[(S3 frontend React)]
  CF -->|/api/*| NG[NGINX gateway]
  U -->|OAuth2 + PKCE| COG[Cognito<br/>Microsoft · Google · cuentas demo]
  NG --> AC[academic]
  NG --> EV[evidence]
  NG --> FU[followup]
  NG --> NO[notifications]
  NG --> AU[audit]
  NG --> RE[reports]
  NG --> CH[chatbot]
  AC & EV & FU & NO & AU & RE & CH <-->|eventos| MQ{{RabbitMQ}}
  AC & EV & FU & NO & AU & RE & CH --> DB[(PostgreSQL<br/>una base por servicio)]
  EV --> S3E[(S3 evidencias)]
  NO --> SES[SES correo]
  SCH[EventBridge Scheduler] --> SQS[SQS revisión diaria] --> NO
```

- **Microservicios con base propia.** Hay 7 servicios y cada uno es dueño de sus datos. Ninguno lee la base de otro.
- **Comunicación por eventos (RabbitMQ).**
  - Cada cambio de estado se publica como evento versionado (`<entidad>.<hecho>.v1`), con el patrón **outbox**: el evento se guarda en la misma transacción que el cambio y luego se publica.
  - El consumidor usa **inbox**: deduplica por `eventId` y usa `aggregateVersion` para ignorar eventos viejos.
  - Cada servicio arma las **proyecciones** que necesita de los demás. Por ejemplo, reports proyecta inscripciones, actividades, evidencias y seguimientos para calcular el dashboard sin consultar a nadie.
- **API interna.** En los pocos casos que necesitan una respuesta en el momento, se usa `/internal/v1/...` con `X-Internal-Token`; NGINX nunca expone esas rutas. Por ejemplo, evidence comprueba con academic que quien revisa es el tutor asignado ("fail closed").
- **Gateway NGINX.**
  - Enruta `/api/v1/<servicio>/...`.
  - Limita a 20 peticiones por segundo por IP y añade cabeceras de seguridad.
  - En AWS rechaza todo lo que no traiga la cabecera secreta de CloudFront.
- **Errores** en RFC 7807 (`application/problem+json`) con un `code` de negocio (`CONVOCATORIA_BLOQUEADA`, `PONDERACIONES_INVALIDAS`, `PERFIL_INCOMPLETO`…).
- **Paginación** uniforme: `page` y `size` (1-100) devuelven `{ items, page, size, total }`.

### Frontend

- **Stack:** React 19 + TypeScript + Vite + Tailwind v4 + React Router 7 + TanStack Query 5 + React Hook Form + Zod, y `react-oidc-context` para el login.
- **Diseño:**
  - Es responsivo de 320 a 2560 px.
  - Usa la marca UIDE (granate #910048, azul #002d72, oro #EAAA00, Source Sans 3); ver [docs/diseno](../diseno).
- **Organización:** `src/modules/<servicio>/` contiene las pantallas de cada dominio y `src/shared/` contiene la autenticación, el cliente de la API, el layout y el menú por rol, y los componentes de UI.

## 3. Módulos

| Servicio | Stack | Es dueño de | Contrato |
|---|---|---|---|
| **academic-service** | NestJS + Prisma | Usuarios y roles, perfil y consentimiento LOPDP, programas y coordinadores, convocatorias, cursos, actividades y ponderaciones, parámetros, postulaciones, asignación de curso y tutor, inscripciones, prórrogas | [academic-service.yaml](../../contracts/openapi/academic-service.yaml) |
| **evidence-service** | NestJS + Prisma | Documentos personales, evidencias por actividad con versiones, revisión (aprobar o rechazar con observación); archivos en S3/MinIO con URL prefirmada | [evidence-service.yaml](../../contracts/openapi/evidence-service.yaml) |
| **followup-service** | NestJS + Prisma | Avance %, semáforo de riesgo, casos (`SEG-AAAA-NNNNNN`), seguimientos, compromisos y respuestas | [followup-service.yaml](../../contracts/openapi/followup-service.yaml) |
| **notifications-service** | NestJS + Prisma | Correos (SES o Mailpit), alertas de vencimiento a 15/10/5/3/1 días sin duplicados, revisión diaria | [notifications-service.yaml](../../contracts/openapi/notifications-service.yaml) |
| **audit-service** | NestJS + Prisma | Bitácora de auditoría (solo anexado) e historial cronológico por postulante | [audit-service.yaml](../../contracts/openapi/audit-service.yaml) |
| **reports-service** | FastAPI + SQLAlchemy | Dashboard (8 indicadores y gráficos), reporte individual en PDF, matriz y trazabilidad en Excel y PDF | [reports-service.yaml](../../contracts/openapi/reports-service.yaml) |
| **chatbot-service** | FastAPI | Esqueleto desplegado (salud, base con pgvector). El asistente RAG con Bedrock es la siguiente fase | [chatbot-service.yaml](../../contracts/openapi/chatbot-service.yaml) |

Librerías compartidas:

- `packages/auth` (`@sgm/auth`): validación del JWT de Cognito, guardas por rol y validación de IDs.
- `packages/events` (`@sgm/events`): outbox, inbox y conexión a RabbitMQ.
- `packages/py-common` (`sgm_common`): el equivalente para los servicios Python.

### Flujo principal

1. El **administrador** crea programas y les asigna coordinadores.
2. El **coordinador** crea la convocatoria, los cursos y las actividades. Las ponderaciones suman 100 y la fecha límite de cada actividad no puede pasar la del curso. Después publica.
3. El **postulante** entra, acepta el consentimiento, completa su perfil y elige un programa.
4. El coordinador le asigna curso y tutor; el postulante se inscribe (o el coordinador lo inscribe con un motivo).
5. El postulante sube evidencias y el **tutor** asignado las aprueba o rechaza.
6. followup recalcula el avance y el riesgo en cada evento y en la revisión diaria. El tutor registra seguimientos y el postulante responde.
7. notifications envía los correos y las alertas; audit registra cada acción; reports alimenta el dashboard y los reportes.

## 4. Roles y permisos

Los roles salen del grupo de Cognito (`cognito:groups` del Access Token). Un usuario sin grupo es **postulante**, y el ID siempre se toma del token, nunca del cuerpo de la petición.

Los permisos se aplican en tres capas:

1. **Interfaz:**
   - el menú y las rutas dependen del rol (`menu.ts`, `Guardias.tsx`);
   - las pantallas de otro rol no se muestran.
2. **API:**
   - cada endpoint declara los roles permitidos (`@Roles`/`RolesGuard` en NestJS, `require_roles` en FastAPI);
   - un rol no autorizado recibe `403`.
3. **Datos:**
   - cada consulta se limita al alcance del usuario: el coordinador ve solo sus programas, el tutor solo sus postulantes asignados y el postulante solo lo suyo;
   - en reports esto lo hacen `Snapshot.scoped()` y `can_read()`.

La matriz completa está en [business-rules.md §6](../business-rules.md#6-permisos). En resumen:

| Rol | Puede |
|---|---|
| Administrador | Usuarios y roles, programas y coordinadores, parámetros de riesgo, bitácora, dashboard y reportes globales |
| Coordinador | Convocatorias, cursos, actividades, ponderaciones, asignación de tutores, prórrogas, dashboard y reportes de sus programas, bitácora en lectura |
| Tutor | Ficha de sus postulantes, revisión de evidencias, seguimientos, reporte individual de sus postulantes |
| Postulante | Perfil, consentimiento, inscripción, carga de evidencias y documentos, mi avance, respuesta a seguimientos, su reporte individual |

## 5. Modelo de datos

Cada servicio tiene su propia base. Además, todas las bases tienen las tablas `OutboxEvent` y `ProcessedEvent` (inbox).

| Base | Tablas principales | Proyecciones (copias de otros servicios) |
|---|---|---|
| academic | `Usuario`, `PerfilPostulante`, `Consentimiento`, `Programa`, `CoordinadorPrograma`, `Convocatoria`, `Curso`, `Actividad`, `Parametro`, `Postulacion`, `Asignacion`, `Inscripcion`, `Prorroga`, `CambioTutor` | — |
| evidence | `DocumentoPersonal`, `Evidencia` (archivo, estado, versión, fecha de carga, observación, revisadoPor, revisadoEn) | `InscripcionProyectada`, `ActividadProyectada`, `ProgramaProyectado` |
| followup | `Calculo` (avance, riesgo y motivos por inscripción), `Caso`, `Seguimiento`, `Compromiso`, `SecuenciaCaso` | `Proyeccion` |
| notifications | `Notificacion`, `Correo` (estado de envío e ID del proveedor), `Recordatorio` (clave única por inscripción, actividad, umbral y fecha), `RevisionDiaria` | `Proyeccion` |
| audit | `RegistroAuditoria` (actor, rol, operación, recurso, resultado, fecha, `correlationId`) | `PostulanteAuditoria`, `InscripcionAuditoria`, `ProgramaAuditoria` |
| reports | `report_projection` (tipo, id, versión, datos JSON) | Todas las que necesitan el dashboard y los reportes |
| chatbot | (reservada; extensión `vector`) | — |

Relaciones principales del núcleo académico:

```mermaid
erDiagram
  Usuario ||--o| PerfilPostulante : tiene
  Usuario ||--o{ Consentimiento : acepta
  Programa ||--o{ CoordinadorPrograma : "lo coordinan"
  Usuario ||--o{ CoordinadorPrograma : coordina
  Programa ||--o{ Convocatoria : abre
  Convocatoria ||--o{ Curso : incluye
  Curso ||--o{ Actividad : define
  Usuario ||--o{ Postulacion : "postula a"
  Programa ||--o{ Postulacion : recibe
  Postulacion ||--o{ Asignacion : "curso y tutor"
  Asignacion ||--o| Inscripcion : genera
  Inscripcion ||--o{ Prorroga : extiende
  Inscripcion ||--o{ CambioTutor : registra
```

Entre servicios, la clave común es `inscripcionId`, junto con `actividadId` y `postulanteId`. Una evidencia, un seguimiento, un recordatorio y un registro de auditoría guardan esos IDs. Así el reporte individual y la trazabilidad pueden unirlos sin consultar otras bases.

Los datos de prueba se cargan con [scripts/demo-datos.sh](../../scripts/demo-datos.sh):

- 1 programa, 1 curso con 4 actividades y 6 postulantes en riesgo bajo, medio y alto, con entregas, revisiones y seguimientos;
- usa el código de cada servicio, de modo que los eventos y proyecciones son los reales.

## 6. Eventos

Están definidos con JSON Schema en [contracts/events](../../contracts/events), dentro de un sobre común ([envelope.schema.json](../../contracts/events/envelope.schema.json)): `eventId`, `eventType`, `producer`, `aggregateId`, `aggregateVersion`, `occurredAt`, `correlationId`, `data`.

| Productor | Eventos |
|---|---|
| academic | `usuario.registrado`, `usuario.actualizado`, `postulante.registrado`, `programa.coordinadores.actualizados`, `convocatoria.publicada`, `curso.actualizado`, `actividad.actualizada`, `inscripcion.creada`, `inscripcion.cancelada`, `tutor.asignado`, `tutor.reasignado`, `plazo.prorrogado` |
| evidence | `documento.cargado`, `evidencia.cargada`, `evidencia.aprobada`, `evidencia.rechazada` |
| followup | `avance.actualizado`, `riesgo.cambiado`, `seguimiento.registrado`, `seguimiento.respondido`, `caso.actualizado` |
| notifications | `correo.enviado`, `correo.fallido`, `revision.diaria.solicitada` |

Los consumidores son:

- **audit:** todos los eventos, para la bitácora y el historial;
- **reports:** los necesarios para sus proyecciones;
- **followup:** los de inscripciones, actividades, evidencias y prórrogas, para recalcular;
- **notifications:** los que generan correos.

## 7. Decisiones principales

| # | Decisión | Por qué |
|---|---|---|
| 1 | Microservicios con una base por servicio y eventos | Cada módulo del enunciado tiene un dueño claro y se puede probar por separado; la integración se ve en los eventos y en la bitácora |
| 2 | Outbox + inbox + `aggregateVersion` | No perder eventos si RabbitMQ cae y no procesarlos dos veces (alertas sin duplicados, avance que cuenta una vez cada actividad) |
| 3 | Proyecciones en vez de consultas entre servicios | El dashboard y los reportes se calculan con datos locales y siguen funcionando aunque otro servicio esté caído |
| 4 | Cognito con Authorization Code + PKCE y roles en grupos | Login institucional (Microsoft), Google y cuentas demo sin guardar contraseñas en SGM |
| 5 | El semáforo evalúa todas las condiciones y gana la más grave | Criterios documentados y configurables (parámetros), con los motivos visibles para el tutor |
| 6 | Revisión diaria por EventBridge Scheduler → SQS | Las alertas a 15/10/5/3/1 días responden a fechas reales; si el sistema estuvo apagado, se envía un solo recordatorio |
| 7 | Documentos en S3 privado con URL prefirmada de corta duración | Los documentos de los postulantes nunca son públicos |
| 8 | Bitácora solo anexada, sin tokens ni contenidos | Trazabilidad de quién hizo qué y cuándo, respetando LOPDP |
| 9 | Infraestructura como código en dos capas (Terraform) | La capa permanente (Cognito, ECR, SES) no se toca; la demo se crea en ~10 min y se destruye sin dejar costos |
| 10 | Errores RFC 7807 con códigos de negocio | El frontend muestra mensajes claros y las validaciones son iguales en la interfaz y en la API |

El registro histórico de decisiones está en [docs/referencia/decisiones.md](../referencia/decisiones.md).

## 8. Seguridad

- **Cifrado en tránsito:** HTTPS en CloudFront.
- **Cifrado en reposo:** RDS, S3 y los discos van cifrados.
- **Red y accesos:**
  - RDS es privado y solo lo alcanza la EC2.
  - La EC2 no tiene SSH, exige IMDSv2 y solo recibe tráfico de CloudFront.
- **Secretos:** están en Secrets Manager, nunca en el repositorio ni en la línea de comandos.
- **Contenedores:** corren sin usuario root y con healthcheck; las imágenes se escanean (Trivy en la CI y ECR al subirlas).
- **Validación:** se valida en el frontend (Zod) y en la API (DTO con class-validator y Pydantic): cédula ecuatoriana con dígito verificador, fechas, ponderaciones.
- Limitaciones conocidas: [auditoria-2026-12-07.md](../despliegue/auditoria-2026-12-07.md).

## 9. Ejecución

- **Local:** `docker compose --profile apps up -d --build` y `cd frontend && npm run dev`; ver el [README](../../README.md).
- **AWS:** `bash scripts/demo-todo.sh`; ver [dia-de-la-exposicion.md](../despliegue/dia-de-la-exposicion.md).
- **CI (GitHub Actions):**
  - TypeScript, frontend (tipos, pruebas, build), Python (ruff, pytest);
  - contratos OpenAPI y eventos;
  - imágenes Docker con Trivy;
  - Terraform (fmt, validate, test);
  - sintaxis de los scripts;
  - verificación de coautoría.
