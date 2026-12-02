# Reglas de negocio

> Estas reglas no se interpretan ni se cambian sin la directora técnica. Los valores marcados como **(param)** se guardan en `parametro` (academic) y el coordinador puede editarlos.

## 1. Avance académico (dueño: followup-service)

```
avance% = Σ ponderación(actividades con evidencia APROBADA) / Σ ponderación(todas las actividades del curso) × 100
```
- Las ponderaciones de un curso suman 100. Si un curso no tiene actividades, `avance% = 0` y estado `SIN_ACTIVIDADES` (no se divide por cero).
- Una actividad cuenta **una sola vez**, aunque llegue `evidencia.aprobada.v1` duplicado o haya varias versiones aprobadas.
- Una evidencia rechazada no suma.
- `diasRestantes = fechaLimiteEfectiva − hoy` (fecha en `America/Guayaquil`). `fechaLimiteEfectiva` = fecha límite del curso o la prórroga vigente del postulante.
- `avanceEsperado% = min(100, díasTranscurridos / díasTotales × 100)`, contando desde `max(inicioCurso, fechaInscripcion)`.
- Si avance = 100 → estado del proceso `COMPLETADO`.

## 2. Semáforo de riesgo (dueño: followup-service)

**Se evalúa en este orden. Gana la primera condición que se cumple.** Cada resultado guarda la lista de motivos.

| Orden | Condición | Resultado |
|---|---|---|
| 0 | El curso aún no comienza | `SIN_RIESGO` (no se muestra semáforo, estado "Por iniciar") |
| 0 | Avance = 100 | `BAJO` + estado `COMPLETADO` |
| 1 | Plazo efectivo vencido con actividades pendientes | `ALTO` |
| 2 | Días sin actividad > **7 (param)** | `ALTO` |
| 3 | Seguimientos sin respuesta ≥ **2 (param)** | `ALTO` |
| 4 | Pasó ≥ **50 % (param)** del plazo y no cargó ninguna evidencia | `ALTO` |
| 5 | Tiene una actividad pendiente que vence en ≤ **10 días (param)** | `MEDIO` |
| 6 | `avanceEsperado − avance ≥ 20 (param)` puntos | `MEDIO` |
| 7 | Ninguna de las anteriores | `BAJO` |

- **Actividad del postulante** = login, carga de evidencia, respuesta a seguimiento. Para el conteo de inactividad se usa `max(ultimaActividad, fechaInscripcion, inicioCurso)`: **un recién inscrito no se penaliza** por días previos.
- **Seguimiento sin respuesta** = seguimiento con `requiereRespuesta = true`, sin respuesta registrada y con más de **3 días (param)** desde su fecha.
- **Recálculo:** con cada evento relevante (`evidencia.*`, `seguimiento.*`, `plazo.prorrogado.v1`, `actividad.actualizada.v1`, `inscripcion.*`) y en la revisión diaria. Si el nivel cambia, se publica `riesgo.cambiado.v1`.
- Al pasar a `ALTO`, se notifica al tutor asignado.
- El semáforo **nunca** excluye automáticamente a un postulante.

## 3. Evidencias (dueño: evidence-service)

Estados: `PENDIENTE → EN_REVISION → APROBADA | RECHAZADA`.
- Rechazar exige observación.
- Tras un rechazo, el postulante carga una nueva versión (`version + 1`), que vuelve a `EN_REVISION`.
- Solo el **tutor asignado** aprueba o rechaza (verificación síncrona, fail closed).
- Se registra: fecha de carga, estado, observaciones, revisado por, fecha de revisión.

## 4. Casos y seguimientos (dueño: followup-service)

- Número de caso: `SEG-<año>-<secuencial 6 dígitos>`, por ejemplo `SEG-2026-000123`.
- Estados de caso: `ABIERTO → EN_SEGUIMIENTO → CON_COMPROMISO → CERRADO_RESUELTO | CERRADO_SIN_RESPUESTA`.
- Tipo de contacto: `LLAMADA | CORREO | WHATSAPP | VIDEOCONFERENCIA | PRESENCIAL`.
- Campos de seguimiento: fecha y hora, tutor, tipo de contacto, acción realizada, resultado, compromisos, observaciones, recomendaciones, próxima acción, fecha de próxima acción, evidencia asociada (opcional), `requiereRespuesta`, respuesta del postulante, fecha de respuesta.
- La respuesta la registra el tutor (si la obtuvo por otro medio) o el postulante desde la app.

## 5. Notificaciones (dueño: notifications-service)

Correos al postulante: registro, inscripción, carga de documentación, evidencia aprobada, evidencia rechazada (con observación), recordatorios de vencimiento. Correo al tutor: postulante pasa a riesgo alto.

**Alertas por vencimiento.** Revisión diaria 08:00 `America/Guayaquil`. Para cada actividad pendiente cuya fecha límite efectiva esté a 15, 10, 5, 3 o 1 día, se envía un recordatorio.
- Clave única: `postulanteId + actividadId + umbral`.
- **Recuperación:** si la revisión no corrió algún día, al ejecutarse envía solo el **umbral más reciente** no enviado (si hoy faltan 12 días y no se mandó el de 15, no se manda tarde).
- Al iniciar el servicio, si la última revisión es anterior a hoy, se ejecuta.

Estados de envío: `PENDING → SENDING → SENT | FAILED`. Se guarda el ID de mensaje del proveedor. Máximo 3 reintentos. Objetivo: minimizar duplicados, no garantizar "exactamente una vez".

## 6. Permisos

| Acción | admin | coordinador | tutor | postulante |
|---|---|---|---|---|
| Usuarios y roles | ✅ | — | — | — |
| Programas, convocatorias, cursos, parámetros | ✅ | ✅ | — | — |
| Asignar o reasignar tutor, prórrogas | ✅ | ✅ | — | — |
| Aprobar/rechazar evidencias | — | — | solo asignados | — |
| Registrar seguimientos | — | — | solo asignados | responder los suyos |
| Cargar evidencias y documentos | — | — | — | solo los suyos |
| Dashboard | global | sus programas | sus postulantes | su avance |
| Reportes | globales | sus programas | sus postulantes | su reporte individual |
| Bitácora | ✅ | lectura | — | — |
| Bandeja del chatbot | — | ✅ | — | — |

## 7. Auditoría (dueño: audit-service)

Se registra: `eventId`, tipo, actor, rol, operación, recurso y su ID, postulante relacionado, resultado, fecha, `correlationId`. **No** se registran tokens, contenidos de documentos ni datos personales innecesarios. Solo anexado. Anonimización por solicitud LOPDP mediante procedimiento documentado.

## 8. Casos de prueba obligatorios (TDD, followup-service)

Claude escribe estas pruebas primero. Codex implementa hasta que pasen.

| ID | Caso | Esperado |
|---|---|---|
| R01 | Curso aún no comienza | `SIN_RIESGO`, estado "Por iniciar" |
| R02 | Inscrito hace 2 días, sin actividad, curso empezó hace 20 | No `ALTO` por inactividad |
| R03 | 8 días sin actividad | `ALTO`, motivo inactividad |
| R04 | Exactamente 7 días sin actividad | No `ALTO` por inactividad (límite es > 7) |
| R05 | 2 seguimientos sin respuesta | `ALTO` |
| R06 | 60 % del plazo transcurrido, 0 evidencias | `ALTO` |
| R07 | Pendiente que vence en 10 días | `MEDIO` |
| R08 | Pendiente que vence en 11 días, al día | `BAJO` |
| R09 | Avance 30 %, esperado 55 % | `MEDIO` |
| R10 | Cumple condición ALTO y MEDIO a la vez | `ALTO` con ambos motivos registrados |
| R11 | Plazo vencido con pendientes | `ALTO` |
| R12 | Prórroga vigente después del vencimiento original | Usa fecha prorrogada, se recalcula |
| R13 | Todas las actividades aprobadas | `BAJO` + `COMPLETADO` |
| A01 | Evidencia rechazada | No suma al avance |
| A02 | `evidencia.aprobada.v1` duplicado (mismo `eventId`) | Avance no cambia |
| A03 | Dos versiones aprobadas de la misma actividad | La actividad cuenta una vez |
| A04 | Curso sin actividades | Avance 0, `SIN_ACTIVIDADES`, sin error |
| E01 | Evento más antiguo llega después de uno más nuevo | No sobrescribe |
| P01 | Tutor reasignado | El tutor anterior pierde acceso al recibir `tutor.reasignado.v1` |
