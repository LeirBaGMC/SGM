# CONTEXTO — Todo lo necesario para retomar el proyecto

> Punto de entrada para cualquier persona o IA que llegue al proyecto sin historia previa.
> Resume y enlaza; las fuentes de verdad siguen siendo `MASTER_PLAN.md`, `docs/business-rules.md`,
> `contracts/` y `PROJECT_STATUS.md`. Si algo aquí contradice esos archivos, mandan ellos.
> Última actualización: 2026-12-06.

## 1. Qué es

**SGM — Sistema de Gestión de Cursos Preparatorios para Programas de Maestría.** Proyecto universitario
(UIDE). Exposición: **jueves 10 de diciembre de 2026**. Código congelado con el tag `demo-v1` el miércoles 9 a las 12:00.

Flujo de negocio principal (D-20):

1. El **administrador** crea programas y les asigna coordinadores.
2. El **coordinador** crea convocatorias, cursos y actividades con ponderaciones (suman 100), publica el curso y luego la convocatoria.
3. El **postulante** entra con Cognito, acepta el consentimiento LOPDP, completa su perfil y **elige un programa** (postulación).
4. El coordinador le **asigna curso y tutor**.
5. El postulante **se inscribe** en el curso asignado (o el coordinador lo inscribe en su nombre con motivo).
6. El postulante sube **evidencias**; el **tutor** las aprueba o rechaza.
7. followup calcula **avance y semáforo de riesgo**; el tutor registra **seguimientos**; notifications manda **correos y alertas** (15/10/5/3/1 días).
8. reports da el **dashboard** (8 indicadores) y 3 **reportes** PDF/Excel; audit guarda la **bitácora** y el **historial**.
9. chatbot responde preguntas frecuentes (RAG) y escala al coordinador (solo si sobra tiempo).

Fuera de alcance: notas, certificados, calendario académico, foro.

## 2. Equipo y forma de trabajo

| Quién | Rol |
|---|---|
| **Katty** (GitHub `LeirBaGMC`) | Dueña del producto. Decide, aprueba cambios de contrato, ejecuta comandos `gh`, fusiona PRs, prueba en el navegador y expone. |
| **Claude** | Directora técnica: arquitectura, contratos, librerías, frontend, revisión de PRs, mensajes de tarea para Codex. |
| **Codex** | Programa los servicios backend asignados, cada uno en su rama y en su propio worktree (`C:/Users/Pandora/.codex/worktrees/...`). |
| **ChatGPT** | Revisión, QA, documentación y matriz de skills. |

Reglas de trabajo que **no se rompen**:

- **Nunca coautoría de IA** en commits ni PRs (sin `Co-Authored-By` ni "Generated with"). El job de CI `sin-coautor-ia` lo rechaza.
- **Contratos** (`contracts/`) solo los cambia Claude y solo con aprobación de Katty; se registra en `PROJECT_STATUS.md` → "Decisiones recientes".
- Codex y Claude **nunca** trabajan en la misma carpeta ni la misma rama. Claude usa un worktree aparte (`C:/Users/Pandora/Desktop/SGM-coord`) con un *junction* a `frontend/node_modules` de la copia principal.
- Katty trabaja en `C:/Users/Pandora/Desktop/SGM` (rama `main`), donde corre `npm run dev` y Docker.
- **No se pegan contraseñas ni secretos en el chat.** Las credenciales viven en archivos ignorados por git (`.env`, `terraform.tfvars`, `frontend/.env.local`).
- Todo se explica a Katty **en español**, con pasos simples y comandos listos para Git Bash.
- Tareas para Codex con la plantilla de `MASTER_PLAN.md` §11: *Tarea / Lee / Rama / Solo puedes modificar / Entrega / Criterio de aceptación / No hagas*.
- Flujo de PR: rama `feature/<modulo>` → PR → CI verde → **Squash and merge** en GitHub (lo hace Katty).

## 3. Arquitectura

- **7 microservicios**, cada uno con su base PostgreSQL propia; se comunican por **eventos en RabbitMQ** (outbox al publicar, inbox con deduplicación por `eventId` al consumir, `aggregateVersion` por entidad para ignorar eventos viejos) y, cuando hace falta, por API interna (`/internal/v1/...` con `X-Internal-Token`).
- **Gateway NGINX** en `:8080`: `http://localhost:8080/api/v1/<servicio>/...`.
- **Auth**: Cognito (Authorization Code + PKCE). Los roles salen de `cognito:groups` del **Access Token**; un usuario sin grupo es postulante. El ID de usuario siempre sale del token.
- **Errores**: RFC 7807 (`application/problem+json`) con `code` (por ejemplo `CONVOCATORIA_BLOQUEADA`, `PONDERACIONES_INVALIDAS`, `PERFIL_INCOMPLETO`).
- **Paginación**: `page`, `size` (1–100) → `{ items, page, size, total }`.

| Servicio | Stack | Dueño de | Estado |
|---|---|---|---|
| `academic-service` | NestJS + Prisma | Usuarios, programas, convocatorias, cursos, actividades, ponderaciones, parámetros, perfil, consentimiento, postulaciones, asignaciones, inscripciones, tutores | ✅ |
| `evidence-service` | NestJS | Documentos personales, evidencias, versiones, revisión (MinIO/S3) | ✅ |
| `followup-service` | NestJS | Avance %, semáforo, casos, seguimientos, compromisos | ✅ |
| `notifications-service` | NestJS | Correos (Mailpit/SES), alertas, revisión diaria | ✅ |
| `reports-service` | FastAPI | Dashboard y reportes PDF/Excel (proyecciones) | ✅ |
| `audit-service` | NestJS | Bitácora e historial | ⏳ asignado a Codex |
| `chatbot-service` | FastAPI | RAG y FAQ | ⏳ opcional |

Librerías compartidas: `packages/auth` (`@sgm/auth`: guardas, roles, `ParseIdPipe`, `ID_REGEX`), `packages/events` (`@sgm/events`), `packages/py-common` (`sgm_common`: `auth.py`, `events.py`, `testing.py`).

### Trampas conocidas (aprendidas en el camino)

- **Los `sub` de Cognito no son UUID RFC 4122** (versión 7, variante `f`). No usar `IsUUID` ni `ParseUUIDPipe` para IDs de usuario: usar `ParseIdPipe` / `@Matches(ID_REGEX)` (NestJS) o el patrón hex 8-4-4-4-12 (FastAPI).
- **El usuario se crea en academic en el primer `GET /me`.** El frontend llama a `/me` en `AppLayout` antes de mostrar cualquier pantalla; sin eso, todo responde 404.
- **academic necesita credenciales AWS** para leer Cognito: Compose monta `~/.aws` en solo lectura (`AWS_PROFILE`, `AWS_DIR` en `.env`). Sin eso: 503 "No se pudo consultar el perfil de Cognito".
- **Fin de línea**: `.gitattributes` fuerza LF en `*.sh`, `*.sql`, `Dockerfile`, etc. Si Postgres falla con `bash\r`, borrar el volumen `sgm_postgres-data` y volver a levantar.
- **MinIO** usa la imagen de Chainguard (las imágenes `minio/minio` y `minio/mc` ya no están en Docker Hub).
- **Fechas**: zona `America/Guayaquil` (UTC−5, sin horario de verano). En el frontend usar siempre `src/shared/fechas.ts` (`formatInTimeZone`), nunca `format` de date-fns-tz: ese no convierte y falla en el CI (UTC).
- Las **ponderaciones y requisitos se bloquean** cuando la convocatoria tiene inscritos (409 `CONVOCATORIA_BLOQUEADA`); los plazos se extienden con **prórroga por postulante**.
- **Guardar el perfil exige consentimiento vigente**; **inscribirse exige perfil completo y consentimiento** (409).

## 4. Frontend

React 19 + TypeScript + Vite 8 + Tailwind v4 + React Router 7 + TanStack Query 5 + React Hook Form + Zod 3 + `react-oidc-context` + Sonner. Pruebas con Vitest + Testing Library (jsdom).

- `src/shared/`: auth (`useSesion`, `useMe`, guardias por rol), API (`crearCliente`, `useApi`, `useMutacion` con toasts e invalidación), layout (`menu.ts` con `PANTALLAS`, `pantallaDe`, `AppLayout`), UI (`Tabla`, `TablaPaginada`, `Formulario` y campos, `Dialogo`, `ConfirmarAccion`, `Migas`, `Semaforo`, estados), `fechas.ts`.
- `src/modules/academic/`: admin (`Usuarios`, `Programas`, `Parametros`), `coordinador/` (Mis programas, Convocatorias, Cursos, Actividades con validador de ponderaciones, Asignación de tutores), `postulante/` (Inscripción, Perfil y consentimiento).
- `src/app/rutas.tsx`: rutas del menú (`CONSTRUIDAS`, carga diferida) + subrutas del coordinador; lo no construido muestra "Pendiente".
- Diseño: `docs/diseno/` (paleta Coconut Milk / Faded Denim / Lacquer Red, `mapa-pantallas.md` con rutas, endpoints y reglas responsive). Responsive de 320 a 2560 px.

| Pantalla | Estado |
|---|---|
| Login, layout, menú por rol | ✅ |
| Admin: usuarios, programas y coordinadores, parámetros | ✅ |
| Coordinador: programas, convocatorias, cursos, actividades, asignación de tutores | ✅ probado de punta a punta con backend real |
| Postulante: inscripción, perfil y consentimiento | 🔄 rama `feature/frontend-postulante` |
| Postulante: mis actividades, subir evidencia, mis documentos, mi avance | ⏳ siguiente |
| Tutor: mis postulantes, ficha, seguimientos, evidencias por revisar | ⏳ |
| Dashboard y reportes | ⏳ (backend listo) |
| Bitácora de auditoría | ⏳ (espera audit-service) |
| FAQ, manual, consultas escaladas | ⏳ (espera chatbot) |

## 5. Cómo levantarlo en local

Requisitos: Docker Desktop abierto, Node 22. En Git Bash:

```bash
cd ~/Desktop/SGM
docker compose --profile apps up -d --build     # bases, RabbitMQ, MinIO, Mailpit, 7 servicios y NGINX
docker compose --profile apps ps                # todos running/healthy
cd frontend && npm run dev                      # http://localhost:5173
```

| Herramienta | Dirección |
|---|---|
| Frontend | http://localhost:5173 |
| API Gateway | http://localhost:8080/api/v1/<servicio>/... |
| RabbitMQ | http://localhost:15672 |
| MinIO | http://localhost:9001 |
| Mailpit | http://localhost:8025 |

- Configuración: `.env` (raíz, desde `.env.example`) y `frontend/.env.local` (desde `frontend/.env.example`: authority, client ID y dominio de Cognito).
- Cuentas demo: Gmail con alias `+rol` (por ejemplo `...+coordinador@gmail.com`); los roles se asignan en la pantalla "Usuarios y roles" o en los grupos de Cognito.
- Si un servicio queda `exited`: `docker compose --profile apps logs --tail 30 <servicio>`.
- Pruebas del frontend: `cd frontend && npm test` (y `TZ=UTC npm test` para imitar el CI), `npm run typecheck`, `npm run build`.

## 6. CI (GitHub Actions)

Jobs: TypeScript (librerías y servicios NestJS), Frontend (tipos, pruebas y build), Python (py-common y FastAPI), Contratos OpenAPI y eventos, Imágenes Docker + Trivy, Terraform y `sin-coautor-ia`. Un PR solo se fusiona con todo en verde.

## 7. AWS (demo)

Opción A: EC2 + Docker Compose + servicios administrados (RDS, S3 + CloudFront, Cognito, SES, SQS/Scheduler, Bedrock para el chatbot). Terraform en dos capas: `infrastructure/terraform/permanent` (Cognito, SES, ECR, Budgets; ya aplicada) y `infrastructure/terraform/demo` (se crea y destruye con `scripts/demo-up.sh` y `scripts/demo-down.sh`). Cognito: pool `us-east-1_ACGYzAbX9`, dominio `sgm-katty-2026`. Login con Google y Microsoft (solo cuentas personales). **Siempre correr `demo-down.sh` después de usar AWS.**

## 8. Pendientes (orden sugerido)

1. Fusionar `feature/frontend-postulante` y probar el flujo postulante ↔ coordinador.
2. Frontend del postulante: Mis actividades, Subir evidencia, Mis documentos, Mi avance.
3. Frontend del tutor: Mis postulantes, Ficha, Evidencias por revisar, Seguimientos.
4. Frontend de Dashboard y Reportes.
5. audit-service (Codex) y luego la pantalla de Bitácora.
6. Datos demo y ensayo completo en AWS (`demo-up` → demo → `demo-down`).
7. Opcional: chatbot-service y sus pantallas; mejora de rendimiento en reports (no leer toda la proyección en cada consulta).
8. Subir `infrastructure/terraform/permanent/.terraform.lock.hcl` en un PR.

## 9. Mapa de documentos

| Archivo | Para qué |
|---|---|
| `MASTER_PLAN.md` | Plan, stack, arquitectura, convenciones, cronograma, plantilla de tareas |
| `docs/business-rules.md` | Reglas de negocio: riesgo, aprobación, evidencias, permisos (§6), auditoría (§7), indicadores y reportes (§8) |
| `PROJECT_STATUS.md` | Estado por módulo, errores conocidos y decisiones recientes |
| `contracts/openapi/*.yaml` | API de cada servicio |
| `contracts/events/` | Catálogo de eventos, esquemas y quién se suscribe a qué |
| `docs/diseno/mapa-pantallas.md` | Pantallas, rutas, endpoints y reglas responsive |
| `docs/referencia/decisiones.md` | Decisiones D-xx (respuestas a preguntas de diseño) |
| `docs/referencia/` | Requerimientos, especificación y modelo de datos del diseño anterior (fuente de requisitos) |
| `AGENTS.md`, `CLAUDE.md` | Instrucciones para Codex y Claude |
| `services/<servicio>/README.md` | Cómo probar cada servicio |
