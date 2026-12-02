# Modelo de Datos y Diccionario

Estado del esquema después de aplicar `V001__esquema_inicial.sql` y `V002__correcciones.sql` (rama `feature/bdd-v002-correcciones`, actualizado con D-19 a D-37). Motor: PostgreSQL 16 con pgvector. Fecha: 15/11/2026.

Los nombres de campos de `docs/openapi.yaml` coinciden con estas columnas. Cuando la API expone un catálogo, muestra su `codigo` en lugar del id (por ejemplo `estado_curso: PUBLICADO` en vez de `estado_curso_id: 2`).

## 1. Convenciones

| Tema | Regla |
| --- | --- |
| Nombres | snake_case, en español, tablas en singular. |
| Claves primarias | `BIGINT GENERATED ALWAYS AS IDENTITY` en tablas de negocio; `SMALLINT` fijo en catálogos (los ids de catálogo no se renumeran porque algunos CHECK y disparadores los usan). |
| Fechas | `TIMESTAMPTZ` para momentos; `DATE` para fechas límite. La base trabaja en America/Guayaquil (`ALTER DATABASE … SET timezone`). |
| Estados y tipos | Tablas catálogo `(id, codigo, nombre)`. Quedan como CHECK solo los conjuntos cerrados que no son estados de proceso: `reporte_generado.tipo` y `formato`, `chat_mensaje.emisor`, `bitacora_auditoria.accion`, `parametro.tipo_dato`. |
| Normalización | Tercera forma normal. Desnormalizaciones controladas en la sección 9. |
| Migraciones | Cada cambio es una migración nueva `Vnnn__nombre.sql`. Las aplicadas no se editan: el runner (`scripts/migrar.sh`) guarda un checksum en `migracion_aplicada` y falla si una cambió. |
| Permisos | La aplicación usa el rol de grupo `rol_aplicacion`: solo lee catálogos; solo agrega en historiales y fotos (bitácora, revisiones, evaluaciones de riesgo, versiones, consentimientos, fuentes de chat); DELETE solo en las tablas donde el contrato borra o reemplaza (actividad, faq, conocimiento indexado, listas de roles y coordinadores, asignaciones de curso sin inscripción, adjuntos); en documento_personal solo se actualiza `archivo_id`; en el resto, sin DELETE (desactivar no borra). Nunca TRUNCATE, DROP ni ALTER. |

Abreviaturas de las tablas: **PK** clave primaria, **FK** clave foránea, **UQ** único, **NN** no nulo.

## 2. Catálogos

Todos tienen las columnas `id SMALLINT PK`, `codigo VARCHAR(30) UQ NN` y `nombre VARCHAR(80) NN`. La aplicación solo los lee.

| Tabla | Valores (id: código) | Origen |
| --- | --- | --- |
| `rol` | 1 ADMIN, 2 COORDINADOR, 3 TUTOR, 4 POSTULANTE | V001 |
| `tipo_documento` | 1 CEDULA_PASAPORTE, 2 TITULO_GRADO, 3 RECORD_ACADEMICO, 4 HOJA_VIDA, 5 CERTIFICADO_IDIOMA, 6 CARTA_MOTIVACION, 7 CARTA_RECOMENDACION, 8 CERTIFICADO_CURSO | V001 (tabla), V002 (filas) |
| `tipo_actividad` | 1 CERTIFICADO, 2 PROYECTO | V001 |
| `estado_inscripcion` | 1 ACTIVA, 2 APROBADA, 3 REPROBADA, 4 RETIRADA | V001 |
| `estado_evidencia` | 1 EN_REVISION, 2 APROBADA, 3 RECHAZADA | V001 |
| `tipo_contacto` | 1 LLAMADA, 2 CORREO, 3 WHATSAPP, 4 VIDEO, 5 PRESENCIAL | V001 |
| `estado_caso` | 1 ABIERTO, 2 EN_PROCESO, 3 SIN_RESPUESTA, 4 CERRADO | V001 |
| `nivel_riesgo` | 1 BAJO, 2 MEDIO, 3 ALTO | V001 |
| `tipo_notificacion` | 1 REGISTRO, 2 INSCRIPCION, 3 CARGA, 4 REVISION, 5 VENCIMIENTO, 6 CONSULTA_ESCALADA, 7 RESPUESTA_CONSULTA | V001, V002 (6 y 7) |
| `estado_curso` | 1 BORRADOR, 2 PUBLICADO, 3 ARCHIVADO | V002 |
| `estado_antivirus` | 1 PENDIENTE, 2 LIMPIO, 3 INFECTADO | V002 |
| `estado_notificacion` | 1 PENDIENTE, 2 ENVIADA, 3 FALLIDA | V002 |
| `estado_reporte` | 1 EN_COLA, 2 LISTO, 3 ERROR | V002 |
| `estado_consulta` | 1 PENDIENTE_ENVIO, 2 ENVIADA, 3 RESPONDIDA, 4 DESCARTADA | V002 |
| `origen_faq` | 1 MANUAL, 2 CONSULTA_ESCALADA | V002 |

`categoria_faq` es un catálogo con forma propia (ver sección 8).

## 3. Usuarios y archivos

### usuario
Persona que usa el sistema, con cualquier rol. El usuario se identifica por el `sub` del token de Cognito.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| cognito_sub | VARCHAR(64) | NN | | UQ | Identificador del usuario en Cognito (en desarrollo, `dev-admin`, `dev-tutor`, etc.). |
| email | VARCHAR(150) | NN | | UQ sobre `lower(email)` | Correo; el backend lo guarda en minúsculas. |
| nombres | VARCHAR(80) | NN | | | |
| apellidos | VARCHAR(80) | NN | | | |
| telefono | VARCHAR(20) | sí | | | |
| activo | BOOLEAN | NN | TRUE | | Desactivar en lugar de borrar. |
| creado_en | TIMESTAMPTZ | NN | now() | | |

### usuario_rol
Roles de cada usuario (un usuario puede tener varios).

| Columna | Tipo | Nulo | Restricciones | Descripción |
| --- | --- | --- | --- | --- |
| usuario_id | BIGINT | NN | PK, FK usuario | |
| rol_id | SMALLINT | NN | PK, FK rol | |

### perfil_postulante
Datos adicionales de quien tiene rol Postulante (RF-10). Su clave es el id del usuario.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| usuario_id | BIGINT | NN | | PK, FK usuario | |
| cedula | VARCHAR(13) | NN | | UQ | Cédula o pasaporte. Dato sensible: nunca en logs. |
| fecha_nacimiento | DATE | sí | | | |
| titulo_tercer_nivel | VARCHAR(150) | sí | | | |
| institucion_titulo | VARCHAR(150) | sí | | | |
| anios_experiencia | SMALLINT | sí | | CHECK ≥ 0 | |
| ciudad | VARCHAR(80) | sí | | | |
| ultima_actividad_en | TIMESTAMPTZ | sí | | | Última actividad (RN-06). La actualizan disparadores al cargar una evidencia y al registrar la respuesta a un seguimiento. Iniciar sesión no cuenta. (V002) |

### archivo
Todo archivo guardado en S3 se registra aquí una sola vez.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| s3_key | VARCHAR(500) | NN | | UQ | Ruta del objeto en el bucket privado. |
| nombre_original | VARCHAR(255) | NN | | | |
| tipo_mime | VARCHAR(100) | NN | | | Tipo real comprobado en el backend. |
| tamanio_bytes | BIGINT | NN | | CHECK > 0 | |
| sha256 | CHAR(64) | NN | | | Huella del contenido. |
| subido_por | BIGINT | NN | | FK usuario | |
| subido_en | TIMESTAMPTZ | NN | now() | | |
| estado_antivirus_id | SMALLINT | NN | 1 | FK estado_antivirus | PENDIENTE al nacer. (V002) |
| analizado_en | TIMESTAMPTZ | sí | | CHECK: nulo si y solo si está PENDIENTE | (V002) |

### documento_personal
Documento personal del postulante por tipo (RF-11). Un documento por tipo, salvo las cartas de recomendación: hasta `MAX_CARTAS_RECOMENDACION` (2, D-21). Reemplazar un documento cambia solo `archivo_id`; el archivo anterior se conserva en `archivo`.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| postulante_id | BIGINT | NN | | FK perfil_postulante; UQ `uq_documento_postulante_tipo_numero` (postulante_id, tipo_documento_id, numero) | |
| tipo_documento_id | SMALLINT | NN | | FK tipo_documento | |
| numero | SMALLINT | NN | 1 | CHECK ≥ 1; disparador `trg_documento_numero`: 1 en todos los tipos; hasta el parámetro en CARTA_RECOMENDACION (error 23514) | (V002, D-21) |
| archivo_id | BIGINT | NN | | UQ, FK archivo | La aplicación solo puede actualizar esta columna. |

### consentimiento_version, consentimiento_aceptacion y consentimiento_revocacion (V002, D-10, D-22)
Textos del consentimiento de datos, quién aceptó cuál y quién lo retiró. Las tres tablas solo admiten agregar filas (UPDATE, DELETE y TRUNCATE fallan). La versión 0.1 tiene el texto de la autora y está marcada como pendiente de revisión legal de la universidad.

| Tabla.columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| consentimiento_version.id | BIGINT | NN | identidad | PK | |
| consentimiento_version.version | VARCHAR(20) | NN | | UQ | Por ejemplo `0.1` (provisional) o `1.0`. |
| consentimiento_version.texto | TEXT | NN | | | Texto mostrado. |
| consentimiento_version.vigente_desde | TIMESTAMPTZ | NN | now() | | La vigente es la de `vigente_desde` más reciente que ya empezó. |
| consentimiento_version.creado_en | TIMESTAMPTZ | NN | now() | | |
| consentimiento_version.pendiente_revision_legal | BOOLEAN | NN | TRUE | | TRUE mientras la universidad no apruebe el texto; la versión aprobada entra como versión nueva con FALSE. |
| consentimiento_aceptacion.id | BIGINT | NN | identidad | PK | |
| consentimiento_aceptacion.usuario_id | BIGINT | NN | | FK usuario; disparador `trg_consent_aceptacion_validar`: no se repite una aceptación de la misma versión mientras la anterior no esté revocada (23505) | Se puede volver a aceptar después de revocar. |
| consentimiento_aceptacion.consentimiento_version_id | BIGINT | NN | | FK consentimiento_version | |
| consentimiento_aceptacion.aceptado_en | TIMESTAMPTZ | NN | now() | | |
| consentimiento_aceptacion.ip | INET | NN | | | IP desde la que aceptó. |
| consentimiento_revocacion.id | BIGINT | NN | identidad | PK | |
| consentimiento_revocacion.consentimiento_aceptacion_id | BIGINT | NN | | UQ, FK consentimiento_aceptacion | Una aceptación se revoca una sola vez. |
| consentimiento_revocacion.revocado_en | TIMESTAMPTZ | NN | now() | | |
| consentimiento_revocacion.ip | INET | NN | | | IP desde la que revocó. |

## 4. Estructura académica

### programa
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| nombre | VARCHAR(150) | NN | | UQ | |
| descripcion | TEXT | sí | | | |
| activo | BOOLEAN | NN | TRUE | | Desactivar = borrado lógico (RF-01). |

### programa_coordinador
Coordinadores asignados a un programa por el administrador (D-08).

| Columna | Tipo | Nulo | Restricciones |
| --- | --- | --- | --- |
| programa_id | BIGINT | NN | PK, FK programa |
| coordinador_id | BIGINT | NN | PK, FK usuario |

### convocatoria
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| programa_id | BIGINT | NN | | FK programa; UQ (programa_id, nombre) | |
| nombre | VARCHAR(100) | NN | | | |
| fecha_inicio | DATE | NN | | | |
| fecha_cierre | DATE | NN | | CHECK fecha_cierre > fecha_inicio | |
| avance_minimo_aprobacion | NUMERIC(5,2) | NN | 70 | CHECK 0 a 100 | Requisito de aprobación (RF-03). |

### curso
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| convocatoria_id | BIGINT | NN | | FK convocatoria; UQ (convocatoria_id, nombre) | |
| nombre | VARCHAR(150) | NN | | | |
| descripcion | TEXT | sí | | | |
| fecha_limite | DATE | NN | | | Fecha límite para entregar el certificado (sección 3). |
| estado_curso_id | SMALLINT | NN | 1 | FK estado_curso | Un disparador impide pasar a PUBLICADO si las ponderaciones no suman 100 (error 23514). (V002) |

### actividad
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK; UQ (id, curso_id) para la FK compuesta de evidencia | |
| curso_id | BIGINT | NN | | FK curso; UQ (curso_id, nombre) | |
| tipo_actividad_id | SMALLINT | NN | | FK tipo_actividad | |
| nombre | VARCHAR(150) | NN | | | |
| descripcion | TEXT | sí | | | |
| ponderacion | NUMERIC(5,2) | NN | | CHECK > 0 y ≤ 100 | Las del curso suman 100 al publicar (RN-01). |
| fecha_limite | DATE | NN | | | |
| obligatoria | BOOLEAN | NN | TRUE | | |
| orden | SMALLINT | NN | 1 | | Orden de presentación. |

## 5. Inscripción y evidencias

### inscripcion
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK; UQ (id, curso_id); UQ (id, postulante_id) (V002) | Las UQ compuestas permiten las FK de evidencia y seguimiento. |
| postulante_id | BIGINT | NN | | FK perfil_postulante; UQ (postulante_id, curso_id); FK compuesta `fk_inscripcion_asignacion` (postulante_id, curso_id) → asignacion_curso | Solo se inscribe a un curso asignado (D-20). |
| curso_id | BIGINT | NN | | FK curso | |
| inscrito_por | BIGINT | NN | | FK usuario | El propio postulante, o el coordinador en casos especiales. (V002, D-20) |
| motivo_inscripcion | TEXT | sí | | CHECK `ck_inscripcion_motivo_si_otro`: obligatorio y no vacío si inscrito_por ≠ postulante_id | (V002, D-20) |
| estado_inscripcion_id | SMALLINT | NN | 1 | FK estado_inscripcion | Estado actual (desnormalización controlada, ver sección 9). |
| fecha_inscripcion | TIMESTAMPTZ | NN | now() | | Inicio del plazo para el avance esperado. |

### postulacion_programa (V002, D-20)
Programa al que aspira el postulante (RF-12, "seleccionar programa"). Así el coordinador solo ve a los postulantes de sus programas.

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| postulante_id | BIGINT | NN | | PK, FK perfil_postulante |
| programa_id | BIGINT | NN | | PK, FK programa |
| creada_en | TIMESTAMPTZ | NN | now() | |

### asignacion_curso (V002, D-20)
Curso que el coordinador asigna a un postulante. La inscripción solo puede crearse sobre una asignación. Se puede borrar solo mientras no exista la inscripción (la clave foránea lo impide).

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| postulante_id | BIGINT | NN | | FK perfil_postulante; UQ (postulante_id, curso_id) |
| curso_id | BIGINT | NN | | FK curso |
| asignado_por | BIGINT | NN | | FK usuario (sale del token) |
| asignado_en | TIMESTAMPTZ | NN | now() | |

### historial_estado_inscripcion
Cada cambio de estado de una inscripción. Solo agregar.

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| inscripcion_id | BIGINT | NN | | FK inscripcion |
| estado_anterior_id | SMALLINT | sí | | FK estado_inscripcion |
| estado_nuevo_id | SMALLINT | NN | | FK estado_inscripcion |
| motivo | TEXT | sí | | |
| cambiado_por | BIGINT | sí | | FK usuario |
| cambiado_en | TIMESTAMPTZ | NN | now() | |

### asignacion_tutor
Historial de tutores de una inscripción (RF-08). La asignación activa es la que tiene `hasta` nulo.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| inscripcion_id | BIGINT | NN | | FK inscripcion; índice único parcial `ux_tutor_activo` (un solo tutor activo) | |
| tutor_id | BIGINT | NN | | FK usuario | Debe tener rol TUTOR (lo valida el backend). |
| asignado_por | BIGINT | NN | | FK usuario | |
| desde | TIMESTAMPTZ | NN | now() | | |
| hasta | TIMESTAMPTZ | sí | | CHECK hasta > desde | |

### evidencia
Archivo entregado por el postulante para una actividad, con versiones (RF-14, RF-15).

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| inscripcion_id | BIGINT | NN | | FK compuesta (inscripcion_id, curso_id) → inscripcion | |
| actividad_id | BIGINT | NN | | FK compuesta (actividad_id, curso_id) → actividad | Las dos FK compuestas impiden apuntar a una actividad de otro curso. |
| curso_id | BIGINT | NN | | | |
| version | SMALLINT | NN | 1 | CHECK ≥ 1; UQ (inscripcion_id, actividad_id, version) | |
| archivo_id | BIGINT | NN | | UQ, FK archivo | |
| estado_evidencia_id | SMALLINT | NN | 1 | FK estado_evidencia | Estado actual (desnormalización controlada). |
| comentario_postulante | TEXT | sí | | | |
| cargada_en | TIMESTAMPTZ | NN | now() | | Fecha de carga (RF-14). Dispara la actualización de `ultima_actividad_en`. (V002) |

### revision_evidencia
Cada aprobación o rechazo (RF-19). Solo agregar.

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| evidencia_id | BIGINT | NN | | FK evidencia |
| revisor_id | BIGINT | NN | | FK usuario |
| estado_evidencia_id | SMALLINT | NN | | FK estado_evidencia |
| observacion | TEXT | sí | | Obligatoria al rechazar (backend). |
| revisado_en | TIMESTAMPTZ | NN | now() | |

## 6. Seguimiento

### seguimiento
Contacto del tutor con el postulante (RF-20 a RF-23).

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| inscripcion_id | BIGINT | NN | | FK compuesta (inscripcion_id, postulante_id) → inscripcion (V002) | No se puede cambiar después. |
| postulante_id | BIGINT | NN | | UQ (postulante_id, numero) (V002) | Se completa desde la inscripción si no se envía. |
| numero | INT | NN | | | Consecutivo por postulante, lo asigna un disparador con candado (el valor enviado se ignora). No se puede cambiar. |
| tutor_id | BIGINT | NN | | FK usuario | Sale del token. |
| tipo_contacto_id | SMALLINT | NN | | FK tipo_contacto | |
| fecha_hora | TIMESTAMPTZ | NN | | | Momento del contacto. |
| accion_realizada | TEXT | NN | | | |
| resultado | TEXT | sí | | | |
| observaciones | TEXT | sí | | | |
| recomendaciones | TEXT | sí | | | |
| proxima_accion | TEXT | sí | | | |
| fecha_proxima_accion | DATE | sí | | | |
| respuesta_postulante | TEXT | sí | | | RF-21. |
| fecha_respuesta | TIMESTAMPTZ | sí | | | Al llenarse actualiza `ultima_actividad_en`. Sin respuesta en 72 h (parámetro) = seguimiento sin respuesta. |
| estado_caso_id | SMALLINT | NN | 1 | FK estado_caso | |
| registrado_en | TIMESTAMPTZ | NN | now() | | |

### compromiso
| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| seguimiento_id | BIGINT | NN | | FK seguimiento |
| descripcion | TEXT | NN | | |
| fecha_limite | DATE | sí | | |
| cumplido | BOOLEAN | NN | FALSE | |

### seguimiento_adjunto
| Columna | Tipo | Nulo | Restricciones |
| --- | --- | --- | --- |
| seguimiento_id | BIGINT | NN | PK, FK seguimiento |
| archivo_id | BIGINT | NN | PK, FK archivo |

## 7. Riesgo, notificaciones y control

### evaluacion_riesgo
Foto del riesgo de una inscripción, diaria y por evento (RF-27). El riesgo actual es la fila más reciente.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| inscripcion_id | BIGINT | NN | | FK inscripcion | |
| nivel_riesgo_id | SMALLINT | NN | | FK nivel_riesgo | |
| avance_real | NUMERIC(5,2) | NN | | CHECK 0 a 100 (V002) | |
| avance_esperado | NUMERIC(5,2) | NN | | CHECK 0 a 100 (V002) | Se limita a 100 cuando el plazo vence (RN-04). |
| motivo | TEXT | NN | | | Qué regla disparó el nivel. |
| evaluado_en | TIMESTAMPTZ | NN | now() | | |

### notificacion
Cada correo, para el historial y la idempotencia (RF-24 a RF-26).

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| destinatario_id | BIGINT | NN | | FK usuario | |
| inscripcion_id | BIGINT | sí | | FK inscripcion | Si se llena, aparece en la línea de tiempo. |
| tipo_notificacion_id | SMALLINT | NN | | FK tipo_notificacion | |
| asunto | VARCHAR(200) | NN | | | |
| clave_idempotencia | VARCHAR(150) | NN | | UQ | Por ejemplo `VENC-insc12-act5-d3`: la misma alerta no se envía dos veces. |
| estado_notificacion_id | SMALLINT | NN | 1 | FK estado_notificacion | Reemplaza a la columna `estado` de V001. (V002) |
| ses_message_id | VARCHAR(100) | sí | | | |
| creada_en | TIMESTAMPTZ | NN | now() | | |
| enviada_en | TIMESTAMPTZ | sí | | | |

### parametro
Umbrales y valores configurables (RF-37). Nunca fijos en el código.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| clave | VARCHAR(50) | NN | | PK | |
| valor | VARCHAR(100) | NN | | CHECK de formato según `tipo_dato` (V002) | |
| tipo_dato | VARCHAR(10) | NN | | CHECK INT, DECIMAL, TEXT, BOOL, LISTA_INT, LISTA_TEXTO | |
| descripcion | TEXT | sí | | | |
| actualizado_por | BIGINT | sí | | FK usuario | |
| actualizado_en | TIMESTAMPTZ | NN | now() | | |

Valores iniciales:

| Clave | Valor | Tipo | Uso |
| --- | --- | --- | --- |
| DIAS_INACTIVIDAD_RIESGO_ALTO | 7 | INT | RN-08 |
| SEGUIMIENTOS_SIN_RESPUESTA_ALTO | 2 | INT | RN-08 |
| BRECHA_AVANCE_RIESGO_ALTO | 20 | DECIMAL | RN-08 y RN-09 (en V001 se llamaba BRECHA_AVANCE_RIESGO_MEDIO) |
| HORAS_SEGUIMIENTO_SIN_RESPUESTA | 72 | INT | RN-07 |
| PORCENTAJE_PLAZO_SIN_EVIDENCIA | 50 | INT | RN-08, "mitad del plazo" |
| TAMANIO_MAX_ARCHIVO_MB | 10 | INT | RNF-03 |
| TIPOS_ARCHIVO_PERMITIDOS | PDF,ZIP | LISTA_TEXTO | RNF-03 |
| MINUTOS_URL_PREFIRMADA | 5 | INT | Sección 7 |
| DIAS_ALERTA_VENCIMIENTO | 15,10,5,3,1 | LISTA_INT | RF-25 |
| MAX_CORREOS_CONSULTAS_POR_COORDINADOR_DIA | 1 | INT | D-12 |
| UMBRAL_SIMILITUD_CONSULTAS | 0.85 | DECIMAL | D-12; se calibra con EmbeddingGemma en la Etapa 3 (D-34) |
| MAX_CARTAS_RECOMENDACION | 2 | INT | D-21 |

### bitacora_auditoria
Quién hizo qué y cuándo (RF-30). Inmutable: UPDATE, DELETE y TRUNCATE fallan.

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| usuario_id | BIGINT | sí | | FK usuario | Nulo en procesos automáticos. |
| accion | VARCHAR(10) | NN | | CHECK INSERT, UPDATE, DELETE, LOGIN, EXPORT | |
| entidad | VARCHAR(60) | NN | | | Nombre de la tabla o recurso. |
| entidad_id | TEXT | sí | | | Texto para admitir claves de parámetros y claves compuestas. (V002) |
| valor_anterior | JSONB | sí | | | Sin datos sensibles. |
| valor_nuevo | JSONB | sí | | | Sin datos sensibles. |
| ip | INET | sí | | | |
| ocurrido_en | TIMESTAMPTZ | NN | now() | | |

### reporte_generado
Trabajos de reporte asíncronos (RF-33 a RF-35).

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK (es el `job_id` de la API) |
| tipo | VARCHAR(20) | NN | | CHECK INDIVIDUAL, MATRIZ, TRAZABILIDAD |
| formato | VARCHAR(4) | NN | | CHECK PDF, XLSX |
| filtros | JSONB | sí | | |
| estado_reporte_id | SMALLINT | NN | 1 | FK estado_reporte (V002, reemplaza `estado`) |
| archivo_id | BIGINT | sí | | FK archivo |
| solicitado_por | BIGINT | NN | | FK usuario |
| solicitado_en | TIMESTAMPTZ | NN | now() | |
| terminado_en | TIMESTAMPTZ | sí | | |

## 8. FAQ, conocimiento y chatbot

### categoria_faq
| Columna | Tipo | Nulo | Restricciones | Descripción |
| --- | --- | --- | --- | --- |
| id | SMALLINT | NN | PK (identidad) | |
| codigo | VARCHAR(30) | NN | UQ (V002) | ADMISION, CURSOS, DOCUMENTOS, PLAZOS_CERTIFICADOS, CUENTA_PLATAFORMA, OTROS |
| nombre | VARCHAR(80) | NN | UQ | |
| orden | SMALLINT | NN | (V002) | |

### faq
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| categoria_id | SMALLINT | NN | | FK categoria_faq | |
| programa_id | BIGINT | sí | | FK programa | Nulo = aplica a todos. |
| pregunta | TEXT | NN | | | Búsqueda por texto con índice GIN `to_tsvector('spanish', pregunta \|\| ' ' \|\| respuesta)`. |
| respuesta | TEXT | NN | | | |
| publicada | BOOLEAN | NN | FALSE | CHECK: si nació de un correo, solo se publica revisada (V002) | FALSE = borrador; el bot igual la usa (RF-46). |
| creado_por | BIGINT | NN | | FK usuario | Si nació de un correo, el coordinador que respondió. |
| creado_en | TIMESTAMPTZ | NN | now() | | (V002) |
| actualizado_en | TIMESTAMPTZ | NN | now() | | |
| origen_faq_id | SMALLINT | NN | 1 | FK origen_faq | (V002) |
| revisado_por | BIGINT | sí | | FK usuario; CHECK va junto con revisado_en | (V002) |
| revisado_en | TIMESTAMPTZ | sí | | | (V002) |

### manual_seccion y manual_seccion_version (V002, RF-40)
Secciones del manual del postulante y su historial. La versión la sube un disparador cuando cambian título o contenido, y la versión anterior se copia al historial (que es inmutable). Hay 11 secciones sembradas con "Pendiente de redactar." y sin publicar.

| Tabla.columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| manual_seccion.id | BIGINT | NN | identidad | PK |
| manual_seccion.codigo | VARCHAR(50) | NN | | UQ |
| manual_seccion.titulo | VARCHAR(200) | NN | | |
| manual_seccion.contenido | TEXT | NN | | |
| manual_seccion.orden | SMALLINT | NN | | |
| manual_seccion.version | INT | NN | 1 | CHECK ≥ 1; la controla la base |
| manual_seccion.publicada | BOOLEAN | NN | FALSE | |
| manual_seccion.actualizado_por | BIGINT | sí | | FK usuario |
| manual_seccion.actualizado_en | TIMESTAMPTZ | NN | now() | |
| manual_seccion_version.id | BIGINT | NN | identidad | PK |
| manual_seccion_version.manual_seccion_id | BIGINT | NN | | FK manual_seccion; UQ (manual_seccion_id, version) |
| manual_seccion_version.version | INT | NN | | |
| manual_seccion_version.titulo | VARCHAR(200) | NN | | |
| manual_seccion_version.contenido | TEXT | NN | | |
| manual_seccion_version.creado_por | BIGINT | sí | | FK usuario |
| manual_seccion_version.creado_en | TIMESTAMPTZ | NN | now() | |

### fuente_conocimiento
Lo que el bot puede leer. Exactamente un origen por fila (CHECK `ck_fuente_un_origen`) y una sola fuente por origen (índices únicos).

| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| faq_id | BIGINT | sí | | FK faq, UQ |
| archivo_id | BIGINT | sí | | FK archivo, UQ |
| curso_id | BIGINT | sí | | FK curso, UQ |
| manual_seccion_id | BIGINT | sí | | FK manual_seccion, UQ (V002) |
| titulo | VARCHAR(200) | NN | | |
| actualizado_en | TIMESTAMPTZ | NN | now() | |

### fragmento_conocimiento
| Columna | Tipo | Nulo | Restricciones | Descripción |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | PK | |
| fuente_id | BIGINT | NN | FK fuente_conocimiento ON DELETE CASCADE; UQ (fuente_id, orden) | |
| orden | INT | NN | | |
| contenido | TEXT | NN | | |
| embedding | vector(768) | NN | índice HNSW coseno | EmbeddingGemma. |

### chat_conversacion
| Columna | Tipo | Nulo | Defecto | Restricciones |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK |
| usuario_id | BIGINT | NN | | FK usuario (sale del token) |
| iniciada_en | TIMESTAMPTZ | NN | now() | |

### chat_mensaje
| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| conversacion_id | BIGINT | NN | | FK chat_conversacion | |
| emisor | VARCHAR(10) | NN | | CHECK USUARIO, BOT | |
| contenido | TEXT | NN | | | |
| util | BOOLEAN | sí | | | Calificación: TRUE útil, FALSE no útil, NULL sin calificar. |
| creado_en | TIMESTAMPTZ | NN | now() | | |

### chat_mensaje_fuente
Fuentes mostradas en una respuesta del bot. Sobreviven al reindexado (V002).

| Columna | Tipo | Nulo | Restricciones | Descripción |
| --- | --- | --- | --- | --- |
| id | BIGINT | NN | PK (V002) | |
| mensaje_id | BIGINT | NN | FK chat_mensaje | |
| fragmento_id | BIGINT | sí | FK fragmento_conocimiento ON DELETE SET NULL | |
| fuente_id | BIGINT | sí | FK fuente_conocimiento ON DELETE SET NULL (V002) | |
| titulo_fuente | VARCHAR(200) | NN | (V002) | Copia del título al momento de responder. |

### consulta_escalada
Pregunta que el bot no supo responder, escalada por correo al coordinador (RF-44).

| Columna | Tipo | Nulo | Defecto | Restricciones | Descripción |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | NN | identidad | PK | |
| codigo | VARCHAR(20) | NN | generada | UQ | `'CONS-' \|\| lpad(id, 6, '0')`, por ejemplo CONS-000128 (D-11). Solo lectura. (V002) |
| pregunta_representativa | TEXT | NN | | | |
| embedding | vector(768) | NN | | índice HNSW coseno | Agrupa preguntas similares. |
| programa_id | BIGINT | sí | | FK programa | |
| coordinador_id | BIGINT | NN | | FK usuario | Un disparador limita los envíos por coordinador y día (D-12). |
| estado_consulta_id | SMALLINT | NN | 1 | FK estado_consulta | Nace PENDIENTE_ENVIO. (V002) |
| respuesta | TEXT | sí | | CHECK obligatoria si RESPONDIDA | Texto limpio del correo del coordinador. |
| faq_generada_id | BIGINT | sí | | FK faq, UQ | |
| enviada_en | TIMESTAMPTZ | sí | | CHECK obligatoria si ENVIADA o RESPONDIDA | (V002: antes era NN con defecto now()) |
| respondida_en | TIMESTAMPTZ | sí | | CHECK obligatoria si RESPONDIDA | |

Funciones de apoyo: `fn_puede_enviar_consulta(coordinador_id)` y `fn_consultas_enviadas_dia(coordinador_id, dia, excluir_id)`.

### consulta_escalada_mensaje
Mensajes de distintos postulantes agrupados en una misma consulta.

| Columna | Tipo | Nulo | Restricciones |
| --- | --- | --- | --- |
| consulta_id | BIGINT | NN | PK, FK consulta_escalada |
| mensaje_id | BIGINT | NN | PK, UQ, FK chat_mensaje |

## 9. Vistas y desnormalizaciones

| Vista | Columnas | Uso |
| --- | --- | --- |
| `v_avance_inscripcion` | inscripcion_id, avance NUMERIC(5,2), actividades_total, actividades_pendientes, obligatorias_pendientes, tiene_obligatorias_pendientes | Avance real (RN-03). Incluye cursos sin actividades (avance 0). Solo cuenta la última versión de cada evidencia. |
| `v_historial` | inscripcion_id, fecha, tipo (SEGUIMIENTO, ENTREGA, REVISION, CORREO, CAMBIO_ESTADO), descripcion, actor_id | Línea de tiempo (RF-29). |
| `v_consentimiento_usuario` | usuario_id, consentimiento_version_id, version, aceptado_en, revocado_en, vigente | Una fila por usuario con su última aceptación; `vigente` es verdadero si es de la versión vigente y no fue revocada. El backend la usa para decidir si pide aceptar (D-22). |
| `v_archivo_descargable` | archivo_id, s3_key, nombre_original, tipo_mime, tamanio_bytes, sha256 | Solo archivos LIMPIOS. Único camino para generar URLs de descarga. |

Desnormalizaciones controladas (justificadas por rendimiento, con historial aparte):

| Dato | Dónde se guarda | Historial |
| --- | --- | --- |
| Estado actual de la inscripción | `inscripcion.estado_inscripcion_id` | `historial_estado_inscripcion` |
| Estado actual de la evidencia | `evidencia.estado_evidencia_id` | `revision_evidencia` |
| Última actividad del postulante | `perfil_postulante.ultima_actividad_en` | Se recalcula desde evidencias y seguimientos |
| Postulante del seguimiento | `seguimiento.postulante_id` | Protegido por FK compuesta con la inscripción |
| Curso de la evidencia | `evidencia.curso_id` | Protegido por dos FK compuestas |

## 10. Reglas que valida el backend (no la base)

- El tutor asignado tiene rol TUTOR; los coordinadores de un programa tienen rol COORDINADOR.
- `actividad.fecha_limite` no pasa de `curso.fecha_limite` (D-29).
- Solo una evidencia EN_REVISION por actividad e inscripción; volver a subir solo si la última está RECHAZADA.
- Tipo real del archivo y tamaño según `parametro`.
- Rechazo de evidencia con observación obligatoria.
- "Actualizar el avance" (RN-06) es subir o volver a subir una evidencia (D-30); lo cubre el disparador de evidencia.
- Asignar un curso exige que sea de un programa del coordinador, que esté PUBLICADO y que el postulante haya elegido ese programa (D-20).

## 11. Tabla técnica

`migracion_aplicada` (esquema public) la crea y usa solo el runner de migraciones (`scripts/migrar.sh`): versión, archivo, checksum y fecha de aplicación. No es parte del modelo de negocio y la aplicación no tiene permisos sobre ella.

## 12. Preguntas respondidas

P-13 (cartas de recomendación: 2, configurable, D-21), P-14 (el bot usa solo secciones publicadas del manual, D-33), P-15 (texto del consentimiento pendiente de revisión legal y revocación, D-22) y P-16 (umbral 0.85, se calibra en la Etapa 3, D-34) quedaron respondidas el 15/11/2026. Ver `docs/decisiones.md`.
