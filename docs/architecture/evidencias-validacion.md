# Evidencias de validación — SGM

Este documento responde a la Parte 7 del enunciado: pruebas funcionales, de roles, de reglas de negocio y de integración entre módulos. Tiene tres secciones:

- **§1–§3:** pruebas automáticas. Corren en cada PR (GitHub Actions) y ningún cambio se fusiona con alguna en rojo.
- **§4:** validación en AWS.
- **§5:** guion de pruebas manuales para la exposición y el video.

## 1. Pruebas automáticas por módulo

| Módulo | Herramienta | Casos | Qué cubren |
|---|---|---|---|
| academic-service | Jest + PostgreSQL real | 23 | Ponderaciones que suman 100, fecha de actividad ≤ fecha del curso, bloqueo con inscritos (`409 CONVOCATORIA_BLOQUEADA`), cédula ecuatoriana, perfil y consentimiento previos a la inscripción, permisos del coordinador por programa |
| evidence-service | Jest | 10 | Estados `PENDIENTE → EN_REVISION → APROBADA/RECHAZADA`, rechazo con observación obligatoria, nueva versión tras rechazo, solo el tutor asignado revisa (fail closed) |
| followup-service | Jest + PostgreSQL real | 41 | Reglas de avance y semáforo (casos R01–R16, A01–A04, E01, P01 de [business-rules §9](../business-rules.md#9-casos-de-prueba-obligatorios-tdd-followup-service)), número de caso `SEG-AAAA-NNNNNN`, seguimiento sin fecha futura |
| notifications-service | Jest | 11 | Recordatorios a 15/10/5/3/1 días sin duplicados, un único recordatorio si el sistema estuvo apagado, días reales en el texto, reintentos de envío |
| audit-service | Jest | 6 | Registro solo anexado, sin datos sensibles, historial por postulante |
| reports-service | pytest | 5 | 8 indicadores, alcance por rol, series de los gráficos, PDF y Excel |
| chatbot-service | pytest | 1 | Salud del servicio |
| `@sgm/auth` | Vitest | 13 | Validación del JWT de Cognito, roles desde `cognito:groups`, IDs de Cognito |
| `@sgm/events` | Vitest | 10 | Outbox, inbox con deduplicación por `eventId`, `aggregateVersion` |
| `sgm_common` (Python) | pytest | 10 | Lo mismo para los servicios Python |
| frontend | Vitest + Testing Library | 123 | Rutas y menú por rol, guardias, formularios y validaciones (Zod), dashboard y gráficos, estados vacíos y de error |

Los números son los casos (`it`/`test`/`def test_`) que había en el código el 9-dic-2026.

**Contratos.** La CI valida los 7 OpenAPI (`openapi-spec-validator`) y comprueba que los ejemplos de `contracts/examples` cumplan los JSON Schema de eventos.

**Seguridad.** Además corren:

- Trivy sobre las 7 imágenes Docker;
- `terraform fmt`, `validate` y `test`;
- revisión de sintaxis de los scripts (`bash -n`).

## 2. Reglas de negocio validadas

| Regla | Prueba |
|---|---|
| Avance = Σ ponderación aprobada / Σ total; una actividad cuenta una vez | followup A01–A03 |
| Curso sin actividades → 0 % sin error | followup A04 |
| Semáforo: se evalúan todas las condiciones y gana la más grave | followup R01–R13 |
| Login no cuenta como actividad | followup R15 |
| Prórroga cambia la fecha efectiva | followup R12 |
| Evento viejo no sobrescribe uno nuevo | followup E01, `@sgm/events` |
| Tutor reasignado pierde acceso | followup P01 |
| Alertas sin duplicados | notifications |
| Ponderaciones suman 100; bloqueo con inscritos | academic |
| Rechazo exige observación | evidence |

## 3. Roles y permisos

| Prueba | Dónde |
|---|---|
| Cada rol ve solo su menú; una ruta de otro rol no se muestra | frontend `rutas.test.tsx` |
| Endpoint con rol no permitido → `403` | `@sgm/auth`, academic |
| Coordinador limitado a sus programas | academic, reports (`test_domain.py`) |
| Tutor limitado a sus postulantes asignados | evidence, followup, reports |
| Postulante solo ve lo suyo | reports `can_read`, followup |

## 4. Integración entre módulos (AWS, 7-dic-2026)

Se desplegó la demo completa en AWS (`demo-up` → `demo-deploy` → `demo-datos`), con estos resultados:

- **Prueba de humo** (`SOLO=humo`): los 7 servicios responden `/health` detrás de CloudFront y NGINX.
- **Datos de demostración:** se cargaron con los endpoints reales, lo que ejercita la cadena completa de eventos:
  1. academic crea la inscripción;
  2. evidence recibe la carga y la aprobación;
  3. followup recalcula el avance y el riesgo;
  4. notifications genera las notificaciones (el envío real por SES depende de que la cuenta salga del sandbox de SES; en el sandbox solo llegan a correos verificados);
  5. audit registra;
  6. reports muestra el dashboard y genera los reportes.
- **Login:** funcionó con Cognito Managed Login (Microsoft, Google y cuenta demo) con las cuentas del equipo y la cuenta demo de tutor.
- **Cierre:** al terminar se destruyó todo con `demo-down` (53 recursos eliminados).

Las capturas de este ensayo se agregan en `docs/evidencias/`. Detalle del despliegue y de los hallazgos: [auditoria-2026-12-07.md](../despliegue/auditoria-2026-12-07.md).

## 5. Guion de validación manual (exposición y video)

Para cada paso, tomen una captura de pantalla y guárdenla en `docs/evidencias/` con el número del paso.

| # | Rol | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Admin | Usuarios y roles → asignar rol | El usuario ve el menú de su nuevo rol al volver a entrar |
| 2 | Coordinador | Crear actividad con ponderaciones que no suman 100 | Mensaje de error; no deja publicar |
| 3 | Coordinador | Editar ponderación con inscritos | `Convocatoria bloqueada` |
| 4 | Postulante | Intentar inscribirse sin perfil completo | Pide completar el perfil |
| 5 | Postulante | Subir evidencia | Estado "En revisión"; llega el correo |
| 6 | Tutor | Rechazar sin observación | No lo permite |
| 7 | Tutor | Aprobar evidencia | El avance del postulante sube y el semáforo se recalcula |
| 8 | Tutor | Registrar seguimiento con fecha futura | Error "no puede ser futura" |
| 9 | Tutor | Abrir una URL del coordinador | No se muestra (sin permiso) |
| 10 | Coordinador | Dashboard con filtros | Indicadores y 6 gráficos cambian según el filtro |
| 11 | Coordinador | Reporte individual (PDF) y matriz (Excel) | Se descargan con los datos del filtro |
| 12 | Admin | Bitácora | Aparecen las acciones de los pasos anteriores con actor, fecha y resultado |

## 6. Limitaciones conocidas

- El asistente virtual (chatbot) está preparado (servicio, base y contrato) pero no implementado.
- "Cumplimiento de fechas" no considera prórrogas individuales; el avance y el semáforo sí las consideran.
- No se hicieron pruebas de carga; la demo corre en una sola EC2 t3.medium.
