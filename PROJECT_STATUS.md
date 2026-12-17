# PROJECT_STATUS

> Lo actualiza quien termina una tarea. Corto y real: qué funciona, qué falta, qué está roto.
> Última actualización: 2026-12-09 — Claude. Para el panorama completo, ver [docs/CONTEXTO.md](docs/CONTEXTO.md).

## Estado por módulo

| Módulo | Responsable | Rama | Estado | Notas |
|---|---|---|---|---|
| Cuentas AWS, Cognito, SES, Bedrock | Katty | — | ✅ Terminado | Login probado con cuenta demo, Google y Microsoft personal. SES con 3 correos. Bedrock se activa al primer uso |
| Plantillas, libs, contratos, Compose, NGINX | Claude | `feature/foundation` | ✅ Terminado | `@sgm/auth`, `@sgm/events`, `sgm_common` con pruebas; 7 servicios creados desde las plantillas; 7 OpenAPI y 23 eventos. **Contratos congelados el jue 3 a las 23:59** |
| Shell frontend + componentes CRUD | Claude | `feature/frontend` | ✅ Hecho | Login Cognito, menú por rol, tabla, formulario y diálogos. |
| Pantallas admin (usuarios, programas, parámetros) | Claude | `feature/frontend-admin` | ✅ Hecho | |
| Pantallas coordinador (programas, convocatorias, cursos, actividades, asignación de tutores) | Claude | `feature/frontend-coordinador` | ✅ Hecho | Faltan FAQ, manual y consultas escaladas (dependen del chatbot). |
| Pantallas postulante (inscripción, perfil y consentimiento) | Claude | `feature/frontend-postulante` | ✅ Hecho | Probado de punta a punta con backend real. |
| Pantallas postulante (mi avance, mis actividades, subir evidencia) | Claude | `feature/frontend-actividades` | ✅ Hecho | |
| Pantalla postulante: mis documentos (8 tipos, PDF hasta 10 MB, reemplazo, hasta 3 cartas de recomendación) | Claude | `feature/frontend-documentos` | ✅ Terminado | Probado con backend real (MinIO): subir, reemplazar, 2 cartas y descarga prefirmada. |
| Pantalla tutor: evidencias por revisar (aprobar/rechazar) | Claude | `feature/frontend-tutor` | ✅ Hecho | Probado de punta a punta (PR #27 y #28). |
| Pantallas tutor: mis postulantes, ficha, casos y seguimientos; respuesta del postulante en Mi avance | Claude | `feature/frontend-tutor-postulantes` | ✅ Terminado | Probado con backend real. El nombre del postulante depende de `usuario.actualizado.v1` (Codex). |
| Dashboard (8 indicadores, filtros, refresco 30 s) y Reportes (matriz, trazabilidad, individual en PDF/Excel); "Descargar mi reporte" del postulante y "Reporte PDF" en la ficha del tutor | Claude | `feature/frontend-reportes` | ✅ Terminado | Reporte individual del postulante probado con backend real. El PDF muestra el tutor y el responsable como UUID (reports-service no proyecta su nombre). |
| Bitácora de auditoría (admin y coordinador: filtros, paginación, detalle) e Historial del postulante en la ficha del tutor | Claude | `feature/frontend-bitacora` | ✅ Terminado | Hecho contra el contrato con pruebas de servidor falso. Falta probar cuando audit-service (Codex) esté listo. |
| Terraform permanent | Claude | — | ✅ Terminado | 37 recursos: Cognito (pool `us-east-1_ACGYzAbX9`, dominio `sgm-katty-2026`), SES, ECR, Budgets |
| Despliegue AWS (imágenes a ECR, compose de AWS, bases en RDS, arranque ordenado por SSM, frontend a S3/CloudFront, prueba de humo) | Claude | `feature/aws-deploy` | ✅ Terminado | Desplegado y probado en AWS real el 2026-12-07 (flujo completo, correos SES, S3, reportes) y destruido. Guía: infrastructure/aws/README.md. Pendiente para Codex: notifications descarta el error de SES (catch vacío) y reports muestra UUID en vez del correo cuando no hay nombre. |
| Datos de la exposición (`scripts/demo-datos.sh`, `SOLO=datos` en AWS) | Claude | `feature/demo-datos` | ✅ Terminado | Probado en local: 6 postulantes quedan en el riesgo planeado (2 bajo, 2 medio, 2 alto) y repetirlo no duplica nada. Falta correrlo en AWS el 9-dic. |
| Terraform demo mínimo | Codex | `feature/aws-terraform` | ✅ Implementado | Capa demo y scripts listos: red sin NAT, EC2/SSM, RDS privado, S3/OAC/CloudFront, Cognito, IAM, secretos y Scheduler→SQS. fmt/validate y plan con proveedores simulados en verde; scripts y 5 rutas SPA probados. Ver infrastructure/terraform/demo/README.md. PR #8 con CI en verde. No se ejecutó apply/destroy ni se desplegaron aplicaciones. |
| academic-service | Codex | `feature/academic` | ✅ Implementado | 49 operaciones de dominio, DTOs, permisos, Cognito, migración, semilla y outbox. Tipos/build y 24 pruebas en verde (PostgreSQL real), incluida la protección contra auto-degradación del admin. Compose healthy; 36/36 eventos publicados a RabbitMQ. PR #7 fusionado. Probar según services/academic-service/README.md. Cognito real no probado. Contacto y roles se propagan vía usuario.actualizado.v1, aprobado el 2026-12-07. Reproducción local en el README. |
| evidence-service | Codex | `feature/evidence` | ✅ Implementado | Contrato HTTP, proyecciones por inbox, outbox transaccional y almacenamiento MinIO/S3. Tipos, build y 9 pruebas en verde con PostgreSQL y MinIO reales. Compose healthy con PostgreSQL y RabbitMQ. PR #10. Ver services/evidence-service/README.md. S3 AWS y Cognito real no probados. |
| followup-service (pruebas TDD) | Claude | `feature/followup` | ✅ Terminado | `test/reglas.spec.ts` (28 pruebas: R01–R16, A01, A03, A04) y `test/followup.database.spec.ts` (A02, E01, P01, R12 con eventos y PostgreSQL). Firmas en `src/domain/reglas.ts` y `projections.ts`. Verificadas con una implementación de referencia que no se subió. Umbrales del semáforo agregados a la semilla de academic. |
| followup-service (implementación) | Codex | `feature/followup` | ✅ Implementado | Avance y semáforo por eventos, parámetros de academic, API de casos, seguimientos y compromisos. Tipos/build y 38 pruebas en verde con PostgreSQL real. Ver services/followup-service/README.md. Cognito real no probado. |
| notifications-service | Codex | `feature/notifications` | ✅ Implementado | Proyecciones, API, SMTP/SES, cron/SQS, revisión diaria y outbox. Tipos, build y 10 pruebas en verde con PostgreSQL y Mailpit reales. Ver services/notifications-service/README.md. SES, SQS y Cognito reales no probados. |
| audit-service | Codex | `feature/audit` | ✅ Implementado | Bitácora append-only e historial por rol. Cola `audit-service.bitacora` registrada en el script de demo. Pruebas locales con PostgreSQL y RabbitMQ y smoke de `/health` documentados en el README del servicio. |
| reports-service | Codex | `feature/reports` | ✅ Implementado | Dashboard, tres reportes PDF/Excel, proyecciones por inbox, permisos y caché de parámetros. Ruff y 4 pruebas con PostgreSQL real en verde. Compose healthy con PostgreSQL y RabbitMQ. Ver services/reports-service/README.md. Los eventos no incluyen observaciones internas ni numeración propia del seguimiento. |
| chatbot-service | Codex | `feature/chatbot` | 🟡 Esqueleto | Salud, base con pgvector y contrato. RAG con Bedrock pendiente: ver docs/mejoras-futuras.md #7 |
| Despliegue rápido (≈15 min), Managed Login UIDE, marca UIDE en el frontend | Claude | #39, #40, #41 | ✅ Terminado | Ver docs/despliegue/ |
| Gráficos de gestión del dashboard (por programa, por tutor, actividades, cumplimiento de fechas) | Claude | #42 | ✅ Terminado | `GET /dashboard` → `graficos` |
| Documentación técnica y evidencias de validación | Claude | #43 | ✅ Terminado | docs/architecture/ |
| El coordinador revisa evidencias de sus programas | Claude | #44 | 🔄 En revisión | Contrato aprobado por Katty el 2026-12-09 |
| Ficha del tutor con contacto del postulante; observaciones y compromisos en el historial | Claude | `feature/seguimiento-trazabilidad` | 🔄 En revisión | Nuevo evento `compromiso.actualizado.v1`. Contrato aprobado el 2026-12-09 |
| Contexto del proyecto, índice de documentación y mejoras futuras | Claude | `feature/contexto-proyecto` | 🔄 En revisión | docs/CONTEXTO.md, docs/README.md, docs/mejoras-futuras.md |
| Pruebas de integración en CI | Codex | `feature/ci-integracion` | Implementado | El workflow reutiliza los Compose de prueba y activa las suites existentes de academic, evidence, followup, notifications, audit y reports. |
| Matriz de skills | ChatGPT | `docs/skills-matrix.md` | ⏳ Pendiente | Llenar con evidencia real, día a día |
| Correcciones de auditoría AWS | Codex | `codex/fixes-auditoria` | 🔨 En revisión | Corrige el marcador de Scheduler, fechas y textos del asistente, mensajes de archivos, descarga, actualización tras inscripción y foco en bitácora. Validar en AWS después de publicarla. |
| Cierre de auditoría para la entrega | Codex | `codex/cierre-auditoria` | 🔨 En revisión | El tutor puede vincular evidencia al registrar un seguimiento. [Resultados y pendientes](docs/auditoria-entrega-sgm.md). |
| Bandeja de consultas escaladas | Codex | `codex/bandeja-consultas` | 🔨 En revisión | Ruta para coordinación y acceso desde Asistente virtual. Validar publicación de la respuesta como FAQ. |
| Alcance de consultas escaladas | Codex | codex/bandeja-por-programa | 🔨 En revisión | La API verifica los programas asignados para listar, leer, responder y descartar consultas. Las consultas históricas sin programa quedan excluidas. |

| Publicación de SGM en AWS desde GitHub Actions | Codex | `codex/deploy-aws` | 🔨 En revisión | Publicación manual con OIDC desde `main`, imágenes en ECR, actualización por SSM y verificación en CloudFront. [Guía](docs/despliegue/github-actions.md). |

Leyenda: ⏳ Pendiente · 🔨 En curso · ✅ Terminado · ❌ Bloqueado

## Errores conocidos
- Auditoría AWS: el historial del tutor muestra el número del caso. Mostrar el número propio del seguimiento requiere persistirlo y exponerlo en OpenAPI.

## Solicitudes a la directora
- Logs de búsquedas: autorizar un formato de acceso de NGINX sin query string ni Referer. Academic sanea su propio registro de solicitudes; el gateway conserva el formato con la petición completa hasta que se apruebe el cambio.
- followup: autorizada la exposición del número individual en el historial. Implementación y migración en el PR #57, pendiente de publicar en AWS.
- academic-service: actualización del lockfile raíz para el SDK de Cognito autorizada por el usuario el 2026-12-06, limitada a esa dependencia y sus subdependencias. Se documentará en el PR.

## Decisiones recientes
- Katty autorizó la creación de programas por coordinadores con asignación automática y el campo opcional `numeroSeguimiento` en el evento de registro. Reportes incluye observaciones y considera prórrogas individuales.
- 2026-12-09: El coordinador también aprueba y rechaza evidencias de sus programas (contrato de evidence). La inscripción incluye los datos de contacto del postulante para el tutor, sin identificación ni fecha de nacimiento (academic 1.1.0). `seguimiento.registrado.v1` suma observaciones, recomendaciones y compromisos, y hay un nuevo evento `compromiso.actualizado.v1`. Aprobado por Katty.
- 2026-12-09: `GET /dashboard` suma `graficos` (cambio compatible). Las opciones FAQ y Consultas escaladas se ocultan hasta que exista el chatbot. Aprobado por Katty.
- 2026-12-06: Nuevo evento `usuario.registrado.v1` (academic, primer ingreso de cualquier rol, con correo y nombres) para el correo al tutor por riesgo alto. notifications también escucha `programa.coordinadores.actualizados.v1`. Recordatorios: un solo correo por inscripción con las actividades que tocan ese día. Aprobado por Katty.
- 2026-12-06: Nuevo evento `programa.coordinadores.actualizados.v1` (academic, lista completa de coordinadores por programa) para aplicar "coordinador: solo sus programas" en evidence, followup y reports sin llamadas síncronas. Aprobado por Katty. evidence-service también escucha `actividad.actualizada.v1`.
- 2026-12-02: Microsoft solo con cuentas personales (tenant `9188040d-…`), porque `common` falla con Cognito. Cuentas demo con Gmail `+rol`.
- 2026-12-02: Opción A (EC2 + Compose + servicios administrados). 7 microservicios. Tutor aprueba evidencias. Cognito con Microsoft + Google. Sin rama `develop`.
- 2026-12-02: Repo `LeirBaGMC/SGM`. Cognito también en local (sin login de desarrollo). Reglas de riesgo y aprobación de la especificación anterior (login no cuenta como actividad). Plan v1.2 con correcciones de revisión: versión por entidad en eventos, garantías de RabbitMQ, Access Token, CloudFront explícito, indicadores y reportes definidos.
- 2026-12-02: Permisos: el admin crea programas y parámetros; el coordinador gestiona convocatorias, cursos y asignaciones solo de sus programas.
- 2026-12-02: CI `verificar-coautoria.yml` revisa commits y descripción de cada PR.
