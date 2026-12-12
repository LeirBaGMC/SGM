# Reglas de negocio

> Estas reglas no se interpretan ni se cambian sin la directora técnica. Los valores marcados como **(param)** se guardan en `parametro` (academic) y solo el administrador puede editarlos (sección 6).

## 1. Avance académico (dueño: followup-service)

```
avance% = Σ ponderación(actividades con evidencia APROBADA) / Σ ponderación(todas las actividades del curso) × 100
```
- Las ponderaciones de un curso suman 100. Si un curso no tiene actividades, `avance% = 0` y estado `SIN_ACTIVIDADES` (no se divide por cero).
- Una actividad cuenta **una sola vez**, aunque llegue `evidencia.aprobada.v1` duplicado o haya varias versiones aprobadas.
- Una evidencia rechazada no suma.
- `diasRestantes = fechaLimiteEfectiva − hoy` (fecha en `America/Guayaquil`). `fechaLimiteEfectiva` = fecha límite del curso o la prórroga vigente del postulante.
- `avanceEsperado% = min(100, díasDesdeInscripción / díasDesdeInscripciónHastaFechaLimiteEfectiva × 100)`. Tope 100 cuando vence el plazo.
- `brecha = avanceEsperado − avance` (en puntos).
- Si avance = 100 → estado del proceso `COMPLETADO`.

**Aprobación del postulante** (indicador "Postulantes aprobados"): `avance ≥ 70 (param)` **y** todas las actividades marcadas como obligatorias aprobadas.

## 2. Semáforo de riesgo (dueño: followup-service)

Definiciones tomadas de la especificación aprobada por la autora (14/11/2026). **Se evalúan todas las condiciones.** Se guardan todos los motivos que se cumplen y el nivel final es el **más grave** (ALTO > MEDIO > BAJO). Las filas 0 son excepciones que se revisan primero.

| Orden | Condición | Resultado |
|---|---|---|
| 0 | El curso aún no comienza | `SIN_RIESGO` (estado "Por iniciar", sin semáforo) |
| 0 | Avance = 100 | `BAJO` + estado `COMPLETADO` |
| 1 | Plazo efectivo vencido con actividades pendientes | `ALTO` |
| 2 | Brecha > **20 (param)** puntos | `ALTO` |
| 3 | Días sin actividad ≥ **7 (param)** | `ALTO` |
| 4 | Seguimientos sin respuesta ≥ **2 (param)** | `ALTO` |
| 5 | Pasó la mitad del plazo (punto medio entre inscripción y fecha límite efectiva) y no cargó ninguna evidencia | `ALTO` |
| 6 | Tiene pendientes y `0 < brecha ≤ 20 (param)` | `MEDIO` |
| 7 | Ninguna de las anteriores | `BAJO` |

- **Actividad del postulante** = subir o volver a subir una evidencia, o responder un seguimiento. **Iniciar sesión no cuenta.** Para la inactividad se cuenta desde `max(ultimaActividad, fechaInscripcion)`: un recién inscrito no se penaliza.
- **Seguimiento sin respuesta** = seguimiento con `requiereRespuesta = true` sin respuesta después de **72 horas (param)**. Se cuenta por postulante.
- El riesgo se calcula por inscripción.
- **Recálculo:** con cada evento relevante (`evidencia.*`, `seguimiento.*`, `plazo.prorrogado.v1`, `actividad.actualizada.v1`, `inscripcion.*`) y en la revisión diaria. Si el nivel cambia, se publica `riesgo.cambiado.v1`.
- Al pasar a `ALTO`, se notifica al tutor asignado.
- El semáforo **nunca** excluye automáticamente a un postulante.

## 2.1 Postulación e inscripción (dueño: academic-service)

1. El postulante elige el programa al que aspira (postulación).
2. El coordinador del programa le asigna un curso preparatorio y un tutor.
3. El postulante se inscribe **solo** en un curso asignado. Requiere perfil completo y consentimiento vigente (`409 PERFIL_INCOMPLETO` o `409 CONSENTIMIENTO_REQUERIDO`).
4. En casos especiales el coordinador lo inscribe en su nombre, con motivo obligatorio (queda en la bitácora).

Validaciones: cédula ecuatoriana con dígito verificador (10 dígitos), pasaporte solo por formato. La fecha límite de una actividad no puede pasar la del curso (`422`). Las ponderaciones de un curso suman 100.

Consentimiento LOPDP: se guarda fecha y versión del texto aceptado. El postulante puede revocarlo; al revocar, se le vuelve a pedir antes de tratar sus datos.

## 3. Evidencias (dueño: evidence-service)

Estados: `PENDIENTE → EN_REVISION → APROBADA | RECHAZADA`.
- Rechazar exige observación.
- Tras un rechazo, el postulante carga una nueva versión (`version + 1`), que vuelve a `EN_REVISION`.
- Aprueban o rechazan el **tutor asignado** (verificación síncrona con academic, fail closed) y el **coordinador del programa** (solo inscripciones activas). Queda registrado quién revisó (`revisadoPor`).
- Se registra: fecha de carga, estado, observaciones, revisado por, fecha de revisión.

## 4. Casos y seguimientos (dueño: followup-service)

- Número de caso: `SEG-<año>-<secuencial 6 dígitos>`, por ejemplo `SEG-2026-000123`.
- Estados de caso: `ABIERTO → EN_SEGUIMIENTO → CON_COMPROMISO → CERRADO_RESUELTO | CERRADO_SIN_RESPUESTA`.
- Tipo de contacto: `LLAMADA | CORREO | WHATSAPP | VIDEOCONFERENCIA | PRESENCIAL`.
- Campos de seguimiento: fecha y hora, tutor, tipo de contacto, acción realizada, resultado, compromisos, observaciones, recomendaciones, próxima acción, fecha de próxima acción, evidencia asociada (opcional), `requiereRespuesta`, respuesta del postulante, fecha de respuesta.
- La respuesta la registra el tutor (si la obtuvo por otro medio) o el postulante desde la app.
- Un seguimiento no puede tener fecha y hora futuras (`422`). Lo futuro va en "próxima acción".

## 5. Notificaciones (dueño: notifications-service)

Correos al postulante: registro, inscripción, carga de documentación (documentos del perfil y evidencias recibidas), evidencia aprobada, evidencia rechazada (con observación), recordatorios de vencimiento. Correo al tutor: postulante pasa a riesgo alto.

**Alertas por vencimiento.** Revisión diaria 08:00 `America/Guayaquil`. Para cada actividad pendiente cuya fecha límite efectiva esté a 15, 10, 5, 3 o 1 día, se envía un recordatorio.
- La fecha límite efectiva de una actividad es su propia fecha límite o, si el postulante tiene una prórroga vigente, la fecha prorrogada (siempre posterior). Las actividades que vencen el mismo día van en un solo correo.
- Clave única: `inscripcionId + actividadId + umbral + fechaLimiteEfectiva`. Una prórroga cambia la fecha y habilita recordatorios nuevos.
- Se envía el recordatorio del umbral `U` en la primera revisión en que `díasRestantes ≤ U`, si todavía no se envió y `díasRestantes` es mayor que el siguiente umbral más bajo. Así, si el sistema estuvo apagado el día 15 y hoy faltan 12, se envía **un** recordatorio. Nunca se envían dos el mismo día.
- El texto del correo siempre muestra los días **reales** que faltan ("Te quedan 12 días"), no el número del umbral.
- Con 0 días o vencido no hay recordatorio: se recalcula el riesgo.
- Al iniciar el servicio, si la última revisión es anterior a hoy, se ejecuta.

Estados de envío: `PENDING → SENDING → SENT | FAILED`. Se guarda el ID de mensaje del proveedor. Máximo 3 reintentos. Objetivo: minimizar duplicados, no garantizar "exactamente una vez".

## 6. Permisos

| Acción | admin | coordinador | tutor | postulante |
|---|---|---|---|---|
| Usuarios y roles | ✅ | — | — | — |
| Crear programas | ✅ | ✅ (asignado como coordinador del programa creado) | — | — |
| Editar y desactivar programas; asignar coordinadores | ✅ | solo lectura de sus programas | — | — |
| Convocatorias, cursos, actividades y ponderaciones | ✅ | solo de sus programas | — | — |
| Parámetros (umbrales de riesgo, plazos) | ✅ | — | — | — |
| Asignar curso, asignar o reasignar tutor, prórrogas | ✅ | solo de sus programas | — | — |
| Aprobar/rechazar evidencias | — | sus programas | solo asignados | — |
| Registrar seguimientos | — | — | solo asignados | responder los suyos |
| Cargar evidencias y documentos | — | — | — | solo los suyos |
| Dashboard | global | sus programas | sus postulantes | su avance |
| Reportes | globales | sus programas | sus postulantes | su reporte individual |
| Bitácora | ✅ | lectura | — | — |
| Bandeja del chatbot | — | ✅ | — | — |

## 7. Auditoría (dueño: audit-service)

Se registra: `eventId`, tipo, actor, rol, operación, recurso y su ID, postulante relacionado, resultado, fecha, `correlationId`. En el historial del postulante, cada seguimiento incluye sus observaciones y compromisos, y cada compromiso agregado, cumplido o reabierto queda como entrada propia (`compromiso.actualizado.v1`) con quién y cuándo. **No** se registran tokens, contenidos de documentos ni datos personales innecesarios. Solo anexado. Anonimización por solicitud LOPDP mediante procedimiento documentado.

## 8. Dashboard e informes (dueño: reports-service)

Tomados del enunciado de la universidad. Todos se filtran por rol (sección 6) y, opcionalmente, por programa, convocatoria y curso.

**Indicadores del dashboard ejecutivo** (se actualizan cada 30 s):

| # | Indicador | Cálculo |
|---|---|---|
| 1 | Total de postulantes | Postulantes con al menos una inscripción activa en el filtro |
| 2 | Cursos activos | Cursos cuya fecha de inicio ya pasó y cuya fecha límite no ha vencido |
| 3 | Postulantes aprobados | Inscripciones que cumplen la regla de aprobación (sección 1) |
| 4 | Postulantes en riesgo | Inscripciones con semáforo ALTO o MEDIO (se muestran separados) |
| 5 | Porcentaje de cumplimiento | Promedio del avance % de las inscripciones activas |
| 6 | Actividades pendientes | Actividades sin evidencia aprobada en inscripciones activas |
| 7 | Seguimientos realizados | Total de seguimientos registrados en el periodo |
| 8 | Seguimientos sin respuesta | Seguimientos que cumplen la definición de "sin respuesta" (sección 2) |

**Gráficos del dashboard** (`GET /dashboard` → `graficos`, mismo alcance por rol y mismos filtros que los indicadores; solo inscripciones activas):

| Gráfico | Cálculo |
|---|---|
| Distribución del riesgo | Inscripciones por nivel del semáforo |
| Cumplimiento por curso | Avance promedio de las inscripciones de cada curso |
| Postulantes por programa | Postulantes distintos por programa y su avance promedio |
| Seguimientos por tutor | Seguimientos del periodo por tutor; aparte, los que siguen sin respuesta pasadas las horas del parámetro |
| Actividades completadas y pendientes | Completada = actividad con evidencia aprobada; el resto, pendiente |
| Cumplimiento de fechas | Por actividad: **a tiempo** o **tarde** comparando la carga de la evidencia aprobada con la fecha límite de la actividad; pendientes **vencidas** (fecha pasada), **por vencer** (vence en 7 días) o **en plazo**. No considera prórrogas individuales |

**Reporte 1. Individual del postulante** (PDF). Datos personales, programa, cursos asignados, actividades realizadas, evidencias entregadas, seguimientos realizados, observaciones, estado actual, nivel de cumplimiento (avance % y semáforo).

**Reporte 2. Matriz consolidada de seguimiento** (Excel y PDF). Una fila por inscripción: nombre del postulante, programa, fecha de inscripción, avance %, días pendientes, tutor asignado, número de seguimientos, estado, riesgo.

**Reporte 3. Informe de trazabilidad** (Excel y PDF). Una fila por seguimiento: número de seguimiento, fecha, responsable, tipo de contacto, acción realizada, resultado, respuesta del postulante, próxima acción, estado final.

## 9. Casos de prueba obligatorios (TDD, followup-service)

Claude escribe estas pruebas primero y las sube a `feature/followup`. **Solo después** Codex implementa en esa rama hasta que pasen.

| ID | Caso | Esperado |
|---|---|---|
| R01 | Curso aún no comienza | `SIN_RIESGO`, estado "Por iniciar" |
| R02 | Inscrito hace 2 días, sin actividad, curso empezó hace 20 | No `ALTO` por inactividad |
| R03 | 7 días sin actividad | `ALTO`, motivo inactividad |
| R04 | 6 días sin actividad, al día | No `ALTO` por inactividad |
| R05 | 2 seguimientos sin respuesta pasadas 72 h | `ALTO` |
| R06 | Pasó la mitad del plazo, 0 evidencias | `ALTO` |
| R07 | Brecha de 15 puntos con pendientes | `MEDIO` |
| R08 | Brecha de exactamente 20 puntos | `MEDIO` (ALTO es > 20) |
| R09 | Brecha de 21 puntos | `ALTO` |
| R10 | Brecha 25 y 8 días sin actividad | `ALTO` con ambos motivos registrados |
| R14 | Seguimiento sin respuesta de solo 48 h | No cuenta como sin respuesta |
| R15 | Iniciar sesión sin subir nada durante 8 días | `ALTO` (el login no es actividad) |
| R16 | Avance 75 % con una obligatoria pendiente | No aprobado |
| R11 | Plazo vencido con pendientes | `ALTO` |
| R12 | Prórroga vigente después del vencimiento original | Usa fecha prorrogada, se recalcula |
| R13 | Todas las actividades aprobadas | `BAJO` + `COMPLETADO` |
| A01 | Evidencia rechazada | No suma al avance |
| A02 | `evidencia.aprobada.v1` duplicado (mismo `eventId`) | Avance no cambia |
| A03 | Dos versiones aprobadas de la misma actividad | La actividad cuenta una vez |
| A04 | Curso sin actividades | Avance 0, `SIN_ACTIVIDADES`, sin error |
| E01 | Evento más antiguo llega después de uno más nuevo | No sobrescribe |
| P01 | Tutor reasignado | El tutor anterior pierde acceso al recibir `tutor.reasignado.v1` |
