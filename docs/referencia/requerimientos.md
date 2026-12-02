# Requerimientos

Detalle de los requerimientos de `docs/especificacion.md` (secciones 3, 5 y 6) con criterios de aceptación verificables, trazados a endpoints (`docs/openapi.yaml`), pantallas (`docs/diseno/mapa-pantallas.md`) y tablas (`docs/modelo-datos.md`). No agrega requisitos: lo que no estaba definido se preguntó a la autora y quedó resuelto en `docs/decisiones.md` (D-19 a D-37).

Fecha: 15/11/2026. Todos los requerimientos son obligatorios; la columna Etapa solo indica el orden de construcción.

## 1. Reglas de negocio transversales

| ID | Regla | Origen |
| --- | --- | --- |
| RN-01 | Las ponderaciones de las actividades de un curso suman exactamente 100. Se valida en el backend al publicar el curso. | Sección 3, sección 9, RF-06 |
| RN-02 | Se aprueba un curso con avance de al menos el mínimo de la convocatoria (70 por defecto) y todas las actividades obligatorias aprobadas. | Sección 3 |
| RN-03 | El avance real es la suma de ponderaciones de las actividades cuya última versión de evidencia está aprobada. | Vista `v_avance_inscripcion` |
| RN-04 | Avance esperado = días transcurridos desde la inscripción ÷ días totales hasta la fecha límite del curso × 100 (lineal). Se limita a 100 cuando vence el plazo (decisión de la directora, 15/11/2026). | Sección 3 |
| RN-05 | Brecha = avance esperado − avance real, en puntos. | Sección 3 |
| RN-06 | Actividad del postulante = subir un archivo, actualizar el avance (subir o volver a subir una evidencia, D-30) o responder un seguimiento. Iniciar sesión no cuenta. | Sección 3, D-30 |
| RN-07 | Seguimiento sin respuesta = el postulante no responde en 72 horas. Se cuenta por postulante. | Sección 3 |
| RN-08 | Riesgo alto si se cumple cualquiera: brecha mayor a 20; 7 días o más sin actividad; 2 seguimientos sin respuesta; ninguna evidencia cargada pasada la mitad del plazo. | Sección 3 |
| RN-09 | Riesgo medio: no es alto, hay pendientes y el avance real está bajo el esperado con brecha de hasta 20. | Sección 3 |
| RN-10 | Riesgo bajo: el avance va dentro de los plazos (ni alto ni medio). | Sección 3 |
| RN-11 | Todos los umbrales de RN-07 a RN-09 y los de alertas, archivos y correos viven en la tabla `parametro`; nunca fijos en el código. | Sección 3, CLAUDE.md regla 8 |
| RN-12 | Un tutor solo ve a sus postulantes asignados; un coordinador solo ve sus programas y los postulantes que los eligieron; el ID de usuario sale siempre del token. | Sección 4, buenas prácticas, D-20 |
| RN-17 | El riesgo se calcula por inscripción; la inactividad y los seguimientos sin respuesta se cuentan por postulante. | D-31 |
| RN-13 | Las evidencias las aprueba o rechaza el tutor asignado o un coordinador del programa. El rechazo exige observación. | Sección 3, RF-19 |
| RN-14 | Un archivo no se descarga hasta que el antivirus lo marque limpio. Solo PDF o ZIP, máximo 10 MB (parámetro). | RNF-03, sección 9 |
| RN-15 | La bitácora de auditoría no se modifica ni se borra, tampoco con TRUNCATE. | RNF-04, sección 9 |
| RN-16 | Fechas y horas en America/Guayaquil en toda la aplicación. | RNF-09 |

## 2. Requerimientos funcionales

Formato de cada criterio: "Dado… cuando… entonces…" resumido. Los endpoints omiten el prefijo `/api/v1`.

### Programas y cursos (Etapa 1)

| ID | Requerimiento | Rol | Criterios de aceptación | Endpoints | Pantalla |
| --- | --- | --- | --- | --- | --- |
| RF-01 | Crear, editar y desactivar programas de maestría y asignar sus coordinadores | Administrador (D-08, D-19) | Nombre único; desactivar no borra datos, oculta el programa de las convocatorias abiertas; cada cambio queda en la bitácora. | `GET/POST /programas`, `GET/PUT/DELETE /programas/{id}`, `PUT /programas/{id}/coordinadores` | Admin: Programas y coordinadores |
| RF-02 | Crear convocatorias por programa con fecha de inicio y cierre | Coordinador del programa (D-19) | Cierre posterior al inicio (422 si no); nombre único dentro del programa (409); un coordinador de otro programa recibe 403. | `GET/POST /programas/{id}/convocatorias`, `PUT /convocatorias/{id}` | Convocatorias |
| RF-03 | Configurar requisitos de aprobación de la convocatoria | Coordinador | Avance mínimo entre 0 y 100, por defecto 70. | `PUT /convocatorias/{id}` | Convocatorias |
| RF-04 | Crear cursos preparatorios dentro de una convocatoria | Coordinador | Nombre único dentro de la convocatoria; nace en estado borrador; solo los cursos publicados admiten inscripciones. | `GET/POST /convocatorias/{id}/cursos`, `PUT /cursos/{id}` | Cursos |
| RF-05 | Crear actividades de tipo certificado PDF o proyecto | Coordinador | Tipo del catálogo `tipo_actividad`; nombre único dentro del curso. | `GET/POST /cursos/{id}/actividades`, `PUT/DELETE /actividades/{id}` | Actividades y ponderaciones |
| RF-06 | Asignar ponderación por actividad validando que el curso sume 100 | Coordinador | Cada ponderación mayor a 0 y hasta 100; publicar un curso que no suma 100 devuelve 422 con la suma actual en `detalle`. | `PUT /cursos/{id}/ponderaciones`, `PUT /cursos/{id}` | Actividades y ponderaciones |
| RF-07 | Definir fecha límite por actividad y por curso | Coordinador | Ambas obligatorias; la de la actividad no pasa la del curso (422, D-29). | `POST/PUT` de cursos y actividades | Cursos, Actividades |
| RF-08 | Asignar tutor a cada postulante | Coordinador | Solo un tutor activo por inscripción; reasignar cierra la asignación anterior (`hasta`) y conserva el historial; el usuario asignado debe tener rol Tutor. | `PUT /inscripciones/{id}/tutor` | Asignación de tutores |

### Postulantes (Etapas 1 y 2)

| ID | Requerimiento | Rol | Criterios de aceptación | Endpoints | Pantalla |
| --- | --- | --- | --- | --- | --- |
| RF-09 | Crear cuenta e iniciar sesión | Postulante | Con Microsoft o con correo y contraseña en Cognito (la app no guarda contraseñas, RNF-02). En el primer ingreso se crea el usuario con rol Postulante a partir del token. En dev, token de desarrollo (D-03, D-13). | `GET /me` | Login |
| RF-10 | Completar perfil | Postulante | Cédula única con validación de formato y dígito verificador si tiene 10 dígitos (D-37); años de experiencia ≥ 0; se pide consentimiento de datos antes de guardar datos personales (D-10, D-24); el postulante puede retirarlo y el sistema lo vuelve a pedir (D-22). | `PUT /me/perfil`, `POST /me/consentimiento`, `POST /me/consentimiento/revocacion` | Perfil, Consentimiento |
| RF-11 | Subir documentos personales (Etapa 2) | Postulante | Un documento vigente por tipo, salvo cartas de recomendación: hasta `MAX_CARTAS_RECOMENDACION` (2, D-21); reemplazar conserva el archivo anterior; PDF o ZIP (RNF-03), tamaño máximo por parámetro. | `POST /me/documentos/upload-url`, `POST /me/documentos`, `GET /me/documentos` | Mis documentos |
| RF-12 | Seleccionar programa e inscribirse al curso asignado | Postulante, Coordinador (D-20) | El postulante elige un programa con convocatoria abierta; el coordinador de ese programa le asigna un curso publicado; el postulante se inscribe solo a un curso asignado (la base lo exige). En casos especiales el coordinador lo inscribe con motivo obligatorio y queda en la bitácora. Una inscripción por curso (409); exige perfil completo y consentimiento vigente (D-35). | `GET /programas/disponibles`, `POST /me/programas`, `GET /programas/{id}/postulantes`, `POST /cursos/{id}/asignaciones`, `DELETE /cursos/{id}/asignaciones/{postulante_id}`, `POST /inscripciones` | Inscripción; Postulantes y asignación de cursos |
| RF-13 | Ver actividades pendientes | Postulante | Lista con estado de la última evidencia, fecha límite y días restantes. | `GET /me/avance` | Mis actividades |
| RF-14 | Cargar evidencias con fecha, estado y observaciones | Postulante | URL prefirmada válida 5 minutos (parámetro); solo se acepta una clave de S3 emitida para ese usuario y esa actividad; tamaño, checksum y tipo real se comprueban en el servidor; nace en estado En revisión; actualiza la última actividad del postulante. | `POST /evidencias/upload-url`, `POST /evidencias` | Subir evidencia |
| RF-15 | Volver a subir una evidencia rechazada conservando versiones | Postulante | Solo si la última versión está rechazada; la versión sube en 1 y las anteriores se conservan; si la última está en revisión o aprobada responde 409. | `POST /evidencias` | Subir evidencia |
| RF-16 | Panel de avance: porcentaje, actividades, días restantes, estado | Postulante | Muestra avance real, esperado, semáforo de riesgo, días hasta la fecha límite del curso y estado de inscripción. | `GET /me/avance` | Mi avance |

### Tutores (Etapa 1)

| ID | Requerimiento | Rol | Criterios de aceptación | Endpoints | Pantalla |
| --- | --- | --- | --- | --- | --- |
| RF-17 | Lista de asignados con semáforo de riesgo | Tutor | Solo sus asignaciones activas; filtro por riesgo; paginada. | `GET /tutor/postulantes` | Mis postulantes |
| RF-18 | Ficha del postulante con información, actividades y riesgo | Tutor | 403 si el postulante no está asignado al tutor. | `GET /inscripciones/{id}/ficha` | Ficha |
| RF-19 | Aprobar o rechazar evidencias con observación | Tutor, Coordinador | Lista de pendientes con `GET /evidencias` (D-23); solo sobre evidencias En revisión; rechazo con observación obligatoria; queda registro en `revision_evidencia`; recalcula el riesgo (RF-27). | `GET /evidencias`, `PATCH /evidencias/{id}/revision`, `GET /inscripciones/{id}/evidencias`, `GET /evidencias/{id}/descarga` | Ficha, Evidencias por revisar |
| RF-20 | Registrar seguimiento con fecha, hora, tipo de contacto, resultado, compromisos, observaciones, recomendaciones y próxima acción | Tutor | Tipo de contacto del catálogo; acción realizada obligatoria; fecha y hora no futuras (D-36); compromisos como lista. | `POST /inscripciones/{id}/seguimientos` | Formulario de seguimiento |
| RF-21 | Registrar respuesta del postulante y estado del caso | Tutor | Registrar la respuesta guarda la fecha de respuesta y cuenta como actividad del postulante (RN-06). | `PATCH /seguimientos/{id}` | Formulario de seguimiento |
| RF-22 | Adjuntar evidencia a un seguimiento | Tutor | Mismas reglas de archivo que RF-14. | `POST /seguimientos/{id}/evidencias/upload-url` (D-32), `POST /seguimientos/{id}/evidencias` | Formulario de seguimiento |
| RF-23 | Numerar seguimientos automáticamente por postulante | Sistema | El número lo asigna la base, sin huecos por concurrencia y sin repetirse para el mismo postulante. | — | — |

### Notificaciones (Etapa 2)

| ID | Requerimiento | Criterios de aceptación |
| --- | --- | --- |
| RF-24 | Correos por registro, inscripción, carga, aprobación o rechazo | Se encolan en SQS y los envía el Lambda notificador por SES; en desarrollo se guardan como archivo. |
| RF-25 | Alertas 15, 10, 5, 3 y 1 día antes del vencimiento, sin repetir | Días desde `parametro`; clave de idempotencia (postulante, actividad, umbral): la misma alerta nunca se envía dos veces. |
| RF-26 | Guardar cada correo enviado en el historial | Fila en `notificacion` con estado, fecha de envío e ID de SES; aparece en la línea de tiempo. |

### Riesgo, trazabilidad y dashboard

| ID | Requerimiento | Etapa | Criterios de aceptación | Endpoints |
| --- | --- | --- | --- | --- |
| RF-27 | Calcular riesgo alto, medio o bajo diariamente y por evento | 1 | Cálculo diario a las 07:00 (America/Guayaquil) y en cada evento (evidencia, revisión, seguimiento); guarda una fila en `evaluacion_riesgo` con el motivo; pruebas unitarias de cada regla RN-04 a RN-10. | Proceso interno |
| RF-28 | Mostrar semáforo en listas, dashboard y reportes | 1 | Color, ícono y texto. | Listados |
| RF-29 | Línea de tiempo cronológica por postulante | 2 | Seguimientos, entregas, revisiones, correos y cambios de estado en orden. | `GET /inscripciones/{id}/historial` |
| RF-30 | Bitácora con quién, qué, cuándo, IP y valores anterior y nuevo | 1 | Toda alta, cambio y baja de datos de negocio queda registrada; inmutable (RN-15). | Proceso interno |
| RF-31 | Indicadores: postulantes, cursos activos, aprobados, en riesgo, cumplimiento, pendientes, seguimientos | 1 | Coordinador ve sus programas; Admin ve todo. | `GET /dashboard/indicadores` |
| RF-32 | Filtros por programa, convocatoria, tutor y fechas | 1 | Todos combinables. | `GET /dashboard/indicadores` |

### Reportes y administración

| ID | Requerimiento | Etapa | Criterios de aceptación | Endpoints |
| --- | --- | --- | --- | --- |
| RF-33 | Reporte individual en PDF | 2 | Generación asíncrona; el tutor solo de sus asignados. | `POST /reportes`, `GET /reportes/{job_id}` |
| RF-34 | Matriz consolidada en Excel y PDF | 2 | Respeta el alcance del rol. | Igual |
| RF-35 | Informe de trazabilidad en Excel y PDF | 2 | Respeta el alcance del rol. | Igual |
| RF-36 | Gestión de usuarios y roles | 1 | Un usuario puede tener varios roles; desactivar no borra. | `GET/POST /usuarios`, `PUT /usuarios/{id}`, `PUT /usuarios/{id}/roles` |
| RF-37 | Parámetros globales del sistema | 1 | El valor se valida según su tipo de dato; queda quién y cuándo lo cambió. | `GET /parametros`, `PUT /parametros` |
| RF-38 | Consulta de la bitácora | 2 | Filtros por usuario, entidad, acción y fechas; solo lectura. | `GET /auditoria` |

### FAQ, conocimiento y bot (Etapa 3)

| ID | Requerimiento | Criterios de aceptación | Endpoints |
| --- | --- | --- | --- |
| RF-39 | Gestionar FAQ por categoría y programa | Lectura pública solo de FAQ publicadas (D-09); gestión del coordinador de sus programas. | `GET /faq`, `POST /faq`, `PUT/DELETE /faq/{id}` |
| RF-40 | Manual del postulante que alimenta al bot | Secciones editables con versión; al guardar se reindexa; el bot solo usa las secciones publicadas (D-33). | `GET/POST /conocimiento/manual`, `PUT /conocimiento/manual/{id}` |
| RF-41 | Entender preguntas en lenguaje natural | Gemma 4 E4B con RAG sobre fragmentos de pgvector. | `POST /chat/conversaciones/{id}/mensajes` |
| RF-42 | Nunca revelar datos de otros usuarios, credenciales, configuración ni arquitectura | Pruebas con preguntas maliciosas (inyección de instrucciones) que deben fallar. | — |
| RF-43 | Responder solo con información del sistema, mostrando fuentes | Cada respuesta guarda sus fuentes en `chat_mensaje_fuente`. | — |
| RF-44 | Si no sabe, decirlo y escalar por correo agrupando similares | Código `CONS-000128` (D-11); un correo por grupo y máximo uno al día por coordinador (D-12); umbral de similitud 0.85, a calibrar en la Etapa 3 (D-34). | `GET /consultas-escaladas` |
| RF-45 | Consultar el avance del postulante logueado con function calling | El ID sale del token, nunca del modelo. | — |
| RF-46 | Guardar conversaciones y calificaciones; respuesta del coordinador → FAQ borrador usada de inmediato | La FAQ borrador entra al índice del bot sin esperar revisión; el coordinador la revisa y publica. | `PATCH /chat/mensajes/{id}/feedback`, `PATCH /faq/{id}/revisar`, `POST /chat/conocimiento/reindexar` |

## 3. Requerimientos no funcionales

| ID | Requerimiento | Cómo se verifica |
| --- | --- | --- |
| RNF-01 | Responsivo de 320 a 2560 px | Revisión en 320, 375, 768, 1280, 1366, 1920 y 2560 px, ventana redimensionada y zoom 200%; pruebas de componentes; auditoría del revisor. |
| RNF-02 | HTTPS, cifrado en reposo con KMS, sin contraseñas en la app | Plantilla SAM revisada con cfn-lint; Cognito guarda las credenciales. |
| RNF-03 | Solo PDF o ZIP, máximo 10 MB, antivirus, bucket privado | Pruebas del backend con archivos falsos por extensión; estado de antivirus en `archivo`. |
| RNF-04 | Bitácora inmutable | Prueba de la migración: UPDATE, DELETE y TRUNCATE fallan. |
| RNF-05 | Menos de 2 s en pantallas normales; reportes en segundo plano | Índices revisados con EXPLAIN ANALYZE; reportes asíncronos. |
| RNF-06 | Disponibilidad del 99% | Servicios administrados de AWS (Etapa 2). |
| RNF-07 | Backup diario, retenido 7 días | Configuración de RDS en la plantilla; una restauración probada. |
| RNF-08 | Ley Orgánica de Protección de Datos Personales | Consentimiento con versión y fecha (D-10), texto pendiente de revisión legal de la universidad y revocable (D-22); el postulante consulta sus datos en su perfil; logs sin datos personales. La solicitud de eliminar datos se modela en la Etapa 2. |
| RNF-09 | Zona horaria America/Guayaquil | Base, backend y frontend configurados; pruebas de fechas límite cerca de medianoche. |
| RNF-10 | El modelo de IA corre en subred privada y solo el backend lo llama | Grupos de seguridad en la plantilla SAM. |

## 4. Preguntas respondidas

Todas las preguntas (P-01 a P-19) quedaron respondidas el 15/11/2026: P-01, P-02, P-13 y P-15 por la autora, y el resto con la recomendación de la directora por encargo de la autora. El detalle está en `docs/decisiones.md` (D-19 a D-37). Hoy no hay preguntas abiertas.
