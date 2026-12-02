# Sistema de Gestión de Cursos Preparatorios: Especificación Técnica (versión 2)

Autora: Katty Yautibug. Fecha: 14/11/2026. Reemplaza a la versión del 13/11/2026: el proyecto se reinicia desde cero. El alcance completo es obligatorio: todo lo de esta especificación se construye y debe quedar con calidad de entrega final.

## 1. Resumen del Proyecto

Plataforma web en AWS para gestionar y dar seguimiento a los cursos preparatorios de postulantes a programas de maestría, con trazabilidad completa de coordinadores, tutores y postulantes. Su valor central es detectar a tiempo a los postulantes en riesgo de incumplimiento.

Además suma un chatbot con Gemma 4 alimentado por FAQ y un manual del postulante. El bot responde solo con información del propio sistema, para que los coordinadores no atiendan consultas repetidas. Lo que el bot no sabe se escala por correo al coordinador y su respuesta alimenta al bot. No hay foro.

| Aspecto | Decisión |
| --- | --- |
| Nube | AWS, arquitectura serverless |
| Frontend | React, Vite y Tailwind |
| Backend | Python 3.12, FastAPI y SQLAlchemy en Lambda (Mangum) |
| Base de datos | PostgreSQL 16 con pgvector (RDS en AWS, Docker en desarrollo) |
| Login | Cognito con Microsoft Entra ID y también correo con contraseña |
| IA | Gemma 4 E4B y EmbeddingGemma, técnica RAG |
| CI/CD | pre-commit, GitHub Actions con OIDC, Docker Compose y Makefile |
| Construcción | Claude Code: Opus 5.5 como directora, Sonnet 5.5 como subagentes, Fable solo en la auditoría final |

## 2. Decisiones Tomadas

Estas decisiones están cerradas. Si el proyecto cambia, se anotan en `docs/decisiones.md` con fecha y motivo.

| ID | Decisión | Porqué |
| --- | --- | --- |
| D-01 | Backend serverless: FastAPI en Lambda con Mangum | Solo se paga por uso y no hay servidores que mantener |
| D-02 | Login con Cognito: Microsoft Entra ID y correo con contraseña. Si pasa a producción con la universidad, solo Microsoft | Permite probar sin depender de cuentas de la universidad |
| D-03 | Desarrollo local sin Cognito: usuarios de prueba con un token de desarrollo, activo solo cuando el entorno es dev | Así el proyecto corre en cualquier computadora sin cuentas de AWS |
| D-04 | Gemma 4 E4B: Ollama en la computadora en desarrollo. En demo y producción, EC2 con GPU apagada fuera de horario con EventBridge Scheduler | Controla el costo |
| D-05 | Correo entrante del coordinador: simulado con correos de prueba como archivos en desarrollo. El dominio propio para SES se compra en la Etapa 3 | No bloquea el desarrollo |
| D-06 | Aclaraciones del enunciado confirmadas (sección 3) | |
| D-07 | Todo se verifica con Docker Compose, `make verificar` y GitHub Actions, nunca solo en una computadora | Se trabaja desde varias computadoras |
| D-08 | El administrador crea programas y asigna coordinadores. El coordinador asigna el curso al postulante | Cierra vacíos del enunciado |
| D-09 | La FAQ se lee sin token (solo lectura). El chatbot exige login | La FAQ es información pública del proceso |
| D-10 | Se guarda el consentimiento de datos personales con fecha y versión del texto | Ley Orgánica de Protección de Datos Personales |
| D-11 | Código de consulta escalada: `CONS-000128`. Asunto del correo: `[Consulta CONS-000128]` | Un solo formato en toda la app |
| D-12 | Un correo por grupo de preguntas similares (agrupadas por embeddings), máximo uno al día por coordinador | Evita saturar a los coordinadores |

## 3. Aclaraciones al Enunciado y Reglas de Riesgo

| Punto del enunciado | Interpretación |
| --- | --- |
| "Se inscriba a un plataforma" | Se refiere a inscribirse a un curso |
| "Plazos máximos" | Fecha límite para entregar el curso finalizado, es decir, el certificado |
| Ponderaciones | Deben sumar 100% por curso |
| Requisitos de aprobación | Avance mínimo de 70% y todas las actividades obligatorias aprobadas |
| Quién aprueba evidencias | El tutor, y también el coordinador |

**Definiciones del riesgo (RF-27).** Todos los umbrales se guardan en la tabla `parametro` y se cambian sin tocar el código.

| Concepto | Definición |
| --- | --- |
| Avance esperado | Lineal en el tiempo: días transcurridos desde la inscripción dividido entre los días totales hasta la fecha límite, por 100 |
| Brecha | Avance esperado menos avance real, en puntos |
| Actividad | Subir un archivo, actualizar el avance o responder un seguimiento. Iniciar sesión no cuenta |
| Seguimiento sin respuesta | El postulante no responde en 72 horas. El conteo es por postulante |
| Mitad del plazo | Punto medio entre la fecha de inscripción y la fecha límite |
| Riesgo alto | Brecha de más de 20 puntos, o 7 días sin actividad, o 2 seguimientos sin respuesta, o ninguna evidencia pasada la mitad del plazo |
| Riesgo medio | Hay pendientes y el avance real está por debajo del esperado, con brecha de hasta 20 puntos |
| Riesgo bajo | El avance va dentro de los plazos |

## 4. Roles del Sistema

Control de acceso por roles (RBAC). Un tutor solo ve a sus postulantes asignados y un coordinador solo ve sus programas. Un mismo usuario puede tener varios roles.

| Rol | Responsabilidades |
| --- | --- |
| Administrador | Configuración general, programas y asignación de coordinadores, usuarios y roles, parámetros, reportes globales, bitácora |
| Coordinador | Convocatorias, cursos, actividades, ponderaciones, asignación de curso y de tutores, indicadores, FAQ y manual del bot, respuesta a consultas escaladas por correo |
| Tutor | Seguimiento de asignados, revisión de evidencias, registro de contactos |
| Postulante | Registro, perfil, documentos, inscripción, carga de evidencias, consulta de avance y chatbot |

## 5. Requerimientos Funcionales

La columna Orden indica en qué etapa de construcción entra cada requerimiento (ver sección 11). Todos son obligatorios: el orden solo sirve para construir con base sólida.

| ID | Módulo | Requerimiento | Orden |
| --- | --- | --- |---|
| RF-01 | Programas | Crear, editar y desactivar programas de maestría | 1 |
| RF-02 | Programas | Crear convocatorias por programa con fecha de inicio y cierre | 1 |
| RF-03 | Programas | Configurar requisitos de aprobación de la convocatoria | 1 |
| RF-04 | Cursos | Crear cursos preparatorios dentro de una convocatoria | 1 |
| RF-05 | Cursos | Crear actividades de tipo certificado PDF o proyecto | 1 |
| RF-06 | Cursos | Asignar ponderación por actividad, validando que el curso sume 100 | 1 |
| RF-07 | Cursos | Definir fecha límite por actividad y por curso | 1 |
| RF-08 | Cursos | Asignar tutor a cada postulante | 1 |
| RF-09 | Postulantes | Crear cuenta e iniciar sesión | 1 |
| RF-10 | Postulantes | Completar perfil | 1 |
| RF-11 | Postulantes | Subir documentos personales | 2 |
| RF-12 | Postulantes | Seleccionar programa e inscribirse al curso asignado | 1 |
| RF-13 | Postulantes | Ver actividades pendientes | 1 |
| RF-14 | Postulantes | Cargar evidencias con fecha, estado y observaciones | 1 |
| RF-15 | Postulantes | Volver a subir una evidencia rechazada conservando versiones | 1 |
| RF-16 | Postulantes | Panel de avance: porcentaje, actividades, días restantes, estado | 1 |
| RF-17 | Tutores | Lista de asignados con semáforo de riesgo | 1 |
| RF-18 | Tutores | Ficha del postulante con información, actividades y riesgo | 1 |
| RF-19 | Tutores | Aprobar o rechazar evidencias con observación | 1 |
| RF-20 | Tutores | Registrar seguimiento: fecha, hora, tipo de contacto, resultado, compromisos, observaciones, recomendaciones, próxima acción | 1 |
| RF-21 | Tutores | Registrar respuesta del postulante y estado del caso | 1 |
| RF-22 | Tutores | Adjuntar evidencia a un seguimiento | 1 |
| RF-23 | Tutores | Numerar seguimientos automáticamente por postulante | 1 |
| RF-24 | Notificaciones | Correos por registro, inscripción, carga, aprobación o rechazo | 2 |
| RF-25 | Notificaciones | Alertas 15, 10, 5, 3 y 1 día antes del vencimiento, sin repetir | 2 |
| RF-26 | Notificaciones | Guardar cada correo enviado en el historial | 2 |
| RF-27 | Riesgo | Calcular riesgo alto, medio o bajo diariamente y por evento | 1 |
| RF-28 | Riesgo | Mostrar semáforo en listas, dashboard y reportes | 1 |
| RF-29 | Trazabilidad | Línea de tiempo cronológica por postulante | 2 |
| RF-30 | Trazabilidad | Bitácora de auditoría con quién, qué, cuándo, IP y valores anterior y nuevo | 1 |
| RF-31 | Dashboard | Indicadores: postulantes, cursos activos, aprobados, en riesgo, cumplimiento, pendientes, seguimientos | 1 |
| RF-32 | Dashboard | Filtros por programa, convocatoria, tutor y fechas | 1 |
| RF-33 | Reportes | Reporte individual en PDF | 2 |
| RF-34 | Reportes | Matriz consolidada en Excel y PDF | 2 |
| RF-35 | Reportes | Informe de trazabilidad en Excel y PDF | 2 |
| RF-36 | Administración | Gestión de usuarios y roles | 1 |
| RF-37 | Administración | Parámetros globales del sistema | 1 |
| RF-38 | Administración | Consulta de la bitácora de auditoría | 2 |
| RF-39 | FAQ | Gestionar FAQ por categoría y programa | 3 |
| RF-40 | Conocimiento | Mantener un manual del postulante que alimenta al bot (proceso, plazos, requisitos, uso de la plataforma) | 3 |
| RF-41 | Bot | Entender preguntas escritas en lenguaje natural, como se le habla a una persona | 3 |
| RF-42 | Bot | Nunca revelar datos de otros usuarios, credenciales, configuración ni detalles internos de la arquitectura | 3 |
| RF-43 | Bot | Responder solo con información del sistema, mostrando fuentes | 3 |
| RF-44 | Bot | Si no encuentra la respuesta, decirlo sin inventar y escalar la pregunta por correo al coordinador, agrupando preguntas similares en un solo correo | 3 |
| RF-45 | Bot | Consultar el avance del postulante logueado con function calling | 3 |
| RF-46 | Bot | Guardar conversaciones y calificaciones, y convertir la respuesta del coordinador en una FAQ borrador que el bot usa de inmediato | 3 |

## 6. Requerimientos No Funcionales

| ID | Requerimiento |
| --- | --- |
| RNF-01 | Responsivo desde 320 px hasta 2560 px, incluidas laptops pequeñas y grandes (ver buenas prácticas) |
| RNF-02 | HTTPS obligatorio, cifrado en reposo con KMS, sin contraseñas guardadas en la app |
| RNF-03 | Archivos solo PDF o ZIP, máximo 10 MB, antivirus y bucket privado |
| RNF-04 | Bitácora de auditoría inmutable |
| RNF-05 | Menos de 2 s en pantallas normales, reportes pesados en segundo plano |
| RNF-06 | Disponibilidad del 99% |
| RNF-07 | Backup diario de la base, retenido 7 días |
| RNF-08 | Cumplir la Ley Orgánica de Protección de Datos Personales de Ecuador |
| RNF-09 | Zona horaria America/Guayaquil en todo el sistema |
| RNF-10 | El modelo de IA corre en subred privada y solo el backend lo llama |

## 7. Arquitectura en AWS

Arquitectura serverless: solo cobra cuando alguien la usa. El usuario entra por CloudFront, la API pasa por API Gateway y una Lambda FastAPI decide todo. La base, el modelo y los documentos nunca quedan expuestos a internet.

```
Usuario -> CloudFront + WAF -> S3 (frontend React)
        -> API Gateway -> Lambda FastAPI -+-> RDS PostgreSQL + pgvector (subred privada)
                              |           +-> EC2 Gemma 4 E4B + EmbeddingGemma (subred privada)
                              |           +-> S3 documentos (privado, KMS)
                              |           +-> SQS -> Lambda notificador -> SES
                              +-> Cognito (valida token, federado con Microsoft)
EventBridge Scheduler: riesgo diario 07:00, alertas, encender y apagar la EC2
SES entrante -> S3 -> Lambda lectora de respuestas del coordinador
```

| Servicio | Para qué |
| --- | --- |
| S3 y CloudFront | Alojar y entregar el frontend con HTTPS |
| WAF | Bloquear ataques comunes |
| API Gateway | Entrada de la API, límite de 30 s por petición |
| Lambda | Backend FastAPI y procesos de fondo |
| RDS PostgreSQL | Base relacional con pgvector |
| S3 documentos | Certificados, proyectos y reportes, con URL prefirmada |
| Cognito | Login federado con Microsoft Entra ID por OIDC |
| EventBridge Scheduler | Riesgo diario, alertas, encendido de la EC2 |
| SQS y SES | Cola, envío de correos y recepción de las respuestas del coordinador |
| EC2 | Gemma 4 y EmbeddingGemma en subred privada |
| Secrets Manager | Contraseña de la base |
| CloudWatch y CloudTrail | Logs, métricas y auditoría de infraestructura |

**Subida de archivos.** El frontend pide una URL prefirmada válida 5 minutos, sube el PDF directo a S3 y confirma con `POST /evidencias`. Las alertas de vencimiento usan una clave de idempotencia (postulante, actividad, umbral) para no enviarse dos veces.

**En desarrollo local** todo corre con Docker Compose (PostgreSQL con pgvector), el backend con uvicorn, el frontend con Vite y Ollama para el modelo. No se necesita cuenta de AWS para programar.

## 8. Chatbot y Base de Conocimiento (Etapa 3)

A Gemma 4 no se le reentrena. Se le pasa el contexto relevante en cada pregunta (técnica RAG, Retrieval-Augmented Generation).

**Cómo responde el bot**

1. El postulante escribe su pregunta como quiera.
2. El backend busca los fragmentos más parecidos en FAQ, manual del postulante, reglamento y cursos.
3. Gemma 4 responde solo con esos fragmentos y muestra la fuente.
4. Si la pregunta es personal, usa function calling para consultar los datos del postulante logueado. El ID sale del token, nunca del modelo.
5. Si no encuentra la respuesta, lo dice sin inventar y el sistema envía la pregunta por correo al coordinador con un código en el asunto, por ejemplo [Consulta #128]. Preguntas similares de otros postulantes se agrupan en ese mismo correo.
6. El coordinador responde el correo desde su bandeja. SES recibe la respuesta, una Lambda la limpia de firmas y texto citado, la envía a todos los postulantes agrupados, crea una FAQ en borrador revisable y reindexa el bot. Requiere un dominio propio y una región con recepción de correo en SES, como us-east-1.

**Manual del postulante.** Base de conocimiento principal. Secciones: proceso de admisión, programas, cursos preparatorios, requisitos de aprobación, plazos y alertas, cómo subir evidencias, estados de una evidencia, semáforo de riesgo, contacto con el tutor, uso de la plataforma y problemas comunes.

**Seguridad del bot.** Solo lee la base de conocimiento, que contiene información pública del proceso. No accede a la base de datos, a la arquitectura, a credenciales ni a configuración.

**Embeddings.** EmbeddingGemma, vectores de 768 dimensiones guardados con pgvector.

**Alojamiento.** Desarrollo: Ollama en la computadora. Demo y producción: EC2 con GPU apagada fuera de horario con EventBridge Scheduler. Revisar precios en la calculadora de AWS.

## 9. Modelo de Datos

Tercera forma normal. Desnormalizaciones controladas: el estado actual de inscripción y evidencia se guarda por rendimiento, con su historial en tablas aparte. El avance y el historial son vistas. Claves foráneas compuestas impiden que una evidencia apunte a una actividad de otro curso. La suma 100 de ponderaciones se valida en el backend al publicar el curso.

| Grupo | Tablas |
| --- | --- |
| Catálogos | rol, tipo_documento, tipo_actividad, estado_inscripcion, estado_evidencia, tipo_contacto, estado_caso, nivel_riesgo, tipo_notificacion |
| Usuarios y archivos | usuario, usuario_rol, perfil_postulante, archivo, documento_personal |
| Académico | programa, programa_coordinador, convocatoria, curso, actividad |
| Inscripción | inscripcion, historial_estado_inscripcion, asignacion_tutor, evidencia, revision_evidencia |
| Seguimiento | seguimiento, compromiso, seguimiento_adjunto |
| Riesgo y avisos | evaluacion_riesgo, notificacion |
| Control | parametro, bitacora_auditoria, reporte_generado |
| FAQ y bot | categoria_faq, faq, fuente_conocimiento, fragmento_conocimiento, chat_conversacion, chat_mensaje, chat_mensaje_fuente, consulta_escalada, consulta_escalada_mensaje |
| Vistas | v_avance_inscripcion, v_historial |

### Correcciones ya identificadas a la migración V001

La migración V001 (`backend/migraciones/V001__esquema_inicial.sql`) es el punto de partida y tiene problemas conocidos. No se edita: el agente bdd los corrige en una migración nueva V002 y la valida aplicando V001 y V002 desde cero en Docker Compose.

| Problema | Corrección |
| --- | --- |
| `tipo_documento` sin filas | Datos semilla: cédula o pasaporte, título de grado, récord académico, hoja de vida, certificado de idioma, carta de motivación, carta de recomendación, certificado del curso |
| `categoria_faq` sin filas | Semilla: Admisión, Cursos, Documentos, Plazos y certificados, Cuenta y plataforma, Otros |
| El manual no tiene dónde guardarse | Tabla `manual_seccion` con texto editable y versión |
| `chat_mensaje_fuente` apunta a fragmentos y reindexar fallaría | Guardar copia de título y fuente y no depender del fragmento al reindexar |
| Faltan tipos de notificación | Agregar consulta escalada y respuesta de consulta |
| `bitacora_auditoria.entidad_id` numérico | Cambiarlo a texto para parámetros y claves compuestas |
| `curso` sin estado de publicación | Estados borrador, publicado y archivado |
| Seguimientos numerados por inscripción | Numerarlos por postulante |
| No se guarda la última actividad | Columna de última actividad del postulante |
| Faltan índices en filtros y uniones | Agregarlos |
| El disparador de bitácora no cubre TRUNCATE | Cubrirlo |
| La vista de avance omite cursos sin actividades | Corregirla e indicar si quedan obligatorias pendientes |
| `archivo` sin resultado de antivirus | Estado pendiente, limpio o infectado. No se descarga hasta estar limpio |
| Consentimiento de datos | Tabla o columnas con fecha y versión del texto |

Además, el agente bdd debe revisar el resto del SQL contra los requerimientos y anotar cualquier otro problema.

## 10. Endpoints de la API

Prefijo `/api/v1`. Todas las rutas exigen token y validan el rol, salvo la lectura de la FAQ. El ID de usuario sale siempre del token. El detalle completo (esquemas, errores, paginación) está en `docs/openapi.yaml`, que manda. Tabla actualizada el 15/11/2026 con las decisiones D-19 a D-37.

| Módulo | Método y ruta | Descripción | Rol |
| --- | --- | --- | --- |
| Usuario | `GET /me` | Datos y rol del usuario logueado | Todos |
| Usuario | `PUT /me/perfil` | Completar perfil | Postulante |
| Usuario | `POST /me/documentos/upload-url`, `POST /me/documentos`, `GET /me/documentos` | Documentos personales | Postulante |
| Usuario | `POST /me/consentimiento`, `POST /me/consentimiento/revocacion` | Aceptar o retirar el consentimiento de datos (D-10, D-22, D-24) | Todos |
| Programas | `GET /programas`, `GET /programas/{id}` | Listar programas (el coordinador solo los suyos) | Admin, Coordinador |
| Programas | `POST /programas`, `PUT/DELETE /programas/{id}`, `PUT /programas/{id}/coordinadores` | Crear, editar, desactivar y asignar coordinadores (D-19) | Admin |
| Programas | `GET/POST /programas/{id}/convocatorias`, `PUT /convocatorias/{id}` | Convocatorias de sus programas | Coordinador |
| Cursos | `GET/POST /convocatorias/{id}/cursos`, `PUT /cursos/{id}` | Cursos | Coordinador |
| Cursos | `GET/POST /cursos/{id}/actividades`, `PUT/DELETE /actividades/{id}` | Actividades | Coordinador |
| Cursos | `PUT /cursos/{id}/ponderaciones` | Ponderaciones, valida suma 100 | Coordinador |
| Inscripción | `GET /programas/disponibles`, `POST /me/programas` | Programas con convocatoria abierta y elegir el programa al que aspira (D-20) | Postulante |
| Inscripción | `GET /programas/{id}/postulantes` | Postulantes que eligieron el programa, con sus cursos asignados (D-20, D-25) | Coordinador, Admin |
| Inscripción | `POST /cursos/{id}/asignaciones`, `DELETE /cursos/{id}/asignaciones/{postulante_id}` | Asignar o quitar un curso a un postulante (D-20) | Coordinador |
| Inscripción | `POST /inscripciones` | Inscribirse a un curso asignado; el coordinador puede inscribir en nombre del postulante con motivo (D-20) | Postulante, Coordinador |
| Inscripción | `GET /inscripciones?programa=&tutor=&riesgo=` | Listado con filtros | Coordinador, Tutor |
| Inscripción | `PUT /inscripciones/{id}/tutor` | Asignar tutor | Coordinador |
| Inscripción | `GET /me/avance` | Panel de avance | Postulante |
| Evidencias | `POST /evidencias/upload-url`, `POST /evidencias` | Subida con URL prefirmada y confirmación | Postulante |
| Evidencias | `GET /evidencias?estado_evidencia=`, `GET /inscripciones/{id}/evidencias`, `GET /evidencias/{id}/descarga` | Evidencias por revisar (D-23), listado y descarga temporal | Tutor, Coordinador |
| Evidencias | `PATCH /evidencias/{id}/revision` | Aprobar o rechazar | Tutor, Coordinador |
| Seguimiento | `GET /tutor/postulantes` | Asignados con semáforo | Tutor |
| Seguimiento | `GET /inscripciones/{id}/ficha` | Ficha del postulante | Tutor |
| Seguimiento | `GET/POST /inscripciones/{id}/seguimientos` | Registrar y listar | Tutor |
| Seguimiento | `PATCH /seguimientos/{id}`, `POST /seguimientos/{id}/evidencias/upload-url`, `POST /seguimientos/{id}/evidencias` | Respuesta, estado y adjuntos (D-32) | Tutor |
| Trazabilidad | `GET /inscripciones/{id}/historial` | Línea de tiempo | Tutor, Coordinador |
| Dashboard | `GET /dashboard/indicadores?programa=&desde=&hasta=` | Indicadores | Coordinador, Admin |
| Reportes | `POST /reportes`, `GET /reportes/{job_id}` | Generación asíncrona PDF o Excel | Coordinador, Tutor, Admin |
| Admin | `GET/POST /usuarios`, `PUT /usuarios/{id}`, `PUT /usuarios/{id}/roles` | Usuarios y roles; el coordinador solo lista tutores con `?rol=TUTOR` (D-25) | Admin (Coordinador en la lista de tutores) |
| Admin | `GET/PUT /parametros`, `GET /auditoria` | Parámetros y bitácora | Admin |
| FAQ | `GET /faq?programa=&categoria=&q=` (sin token), `POST /faq`, `PUT/DELETE /faq/{id}` | FAQ pública y gestión | Público lee, Coordinador gestiona |
| Conocimiento | `GET/POST /conocimiento/manual`, `PUT /conocimiento/manual/{id}` | Secciones del manual del postulante | Todos leen, Coordinador edita |
| Conocimiento | `GET /consultas-escaladas?estado=` | Consultas enviadas y respondidas por correo | Coordinador |
| Conocimiento | `PATCH /faq/{id}/revisar` | Revisar y publicar una FAQ creada desde un correo | Coordinador |
| Chat | `POST /chat/conversaciones`, `POST /chat/conversaciones/{id}/mensajes` | Conversar con el bot | Todos |
| Chat | `PATCH /chat/mensajes/{id}/feedback`, `POST /chat/conocimiento/reindexar` | Calificación y reindexado | Todos, Admin |

**Procesos internos:** Lambda diaria de riesgo y alertas, Lambda notificador desde SQS hacia SES, Lambda de reportes (WeasyPrint y openpyxl), Lambda indexadora de conocimiento, Lambda lectora de respuestas por correo y Lambda migradora.

## 11. Orden de Construcción (todo entra)

Se construye en etapas para que cada capa tenga una base sólida debajo. No se recorta nada: el proyecto termina cuando las 4 etapas están completas, auditadas y desplegadas.

| Etapa | Contenido |
| --- | --- |
| 0. Base | Entorno reproducible (Docker Compose, Makefile, pre-commit, CI), `openapi.yaml`, V002, mapa de pantallas |
| 1. Núcleo | Login, usuarios y roles, programas, convocatorias, cursos, actividades, ponderaciones, inscripción, evidencias con revisión, seguimiento, semáforo de riesgo, dashboard |
| 2. Operación | Documentos personales, correos y alertas, línea de tiempo, bitácora visible, reportes PDF y Excel, despliegue en AWS |
| 3. Inteligencia | FAQ, manual, chatbot con Gemma 4, consultas escaladas por correo, dominio para SES |
| 4. Cierre | Auditoría final de seguridad y pulido, pruebas completas, responsive revisado en todos los tamaños, documentación |

**Cierre de cada etapa:** CI en verde, `make verificar` en verde, la autora prueba a mano y el subagente revisor audita antes de pasar a la siguiente. Calidad objetivo: lista para entregar y presentar.

## 12. Estructura del Repositorio

```
cursos-preparatorios/
├── CLAUDE.md                   -> contexto y reglas para los agentes
├── .claude/
│   ├── settings.json
│   └── agents/                 -> un archivo por subagente
├── docs/
│   ├── especificacion.md       -> este archivo
│   ├── buenas-practicas.md
│   ├── requerimientos.md
│   ├── openapi.yaml            -> contrato de la API (lo crea la directora)
│   ├── modelo-datos.md
│   ├── manual-postulante.md
│   └── diseno/                 -> plantillas, tokens y mapa de pantallas
├── .github/
│   ├── workflows/              -> ci-backend, ci-frontend, ci-infra, seguridad, deploy
│   ├── dependabot.yml
│   └── pull_request_template.md
├── .pre-commit-config.yaml
├── backend/
│   ├── pyproject.toml
│   ├── app/                    -> main.py, core, db, models, schemas, repositories, services, api/v1, ia, workers
│   ├── migraciones/            -> V001__esquema_inicial.sql y siguientes
│   └── tests/
├── frontend/
│   ├── package.json
│   ├── src/                    -> api, auth, components, pages por rol, hooks, mocks, utils
│   └── tests/
├── infra/
│   ├── template.yaml           -> AWS SAM
│   └── samconfig.toml          -> entornos dev y prod
└── modelo-ia/
    ├── Modelfile
    └── user-data.sh
```

**Pantallas por rol**

| Rol | Pantallas |
| --- | --- |
| Público | Login con Microsoft o correo, FAQ pública |
| Postulante | Mi avance, mis actividades, subir evidencia, mis documentos, perfil, manual del postulante, chatbot flotante |
| Tutor | Mis postulantes con semáforo, ficha con pestañas (Datos, Actividades, Evidencias, Seguimientos, Historial), formulario de seguimiento, evidencias por revisar |
| Coordinador | Programas, convocatorias, cursos y actividades con validador de ponderaciones, asignación de tutores, dashboard, reportes, gestión de FAQ y del manual, consultas escaladas por correo |
| Admin | Usuarios y roles, parámetros, bitácora |

## 13. Reglas de GitHub

- Ningún commit ni PR lleva a Claude ni a ninguna IA como coautor o colaborador. Tres capas: regla en `CLAUDE.md`, `.claude/settings.json` sin atribución, y el hook y job de CI que lo bloquean (ver `docs/ci-cd.md`).
- Flujo: rama desde `develop` por tipo (`feature/`, `fix/`, `docs/`, `chore/`), commits con Conventional Commits pasando pre-commit, actualizar la rama con `develop` y resolver conflictos en la rama, PR con plantilla, CI en verde, merge solo sin conflictos con Squash and merge, borrar la rama. A `main` solo por PR desde `develop` aprobado por una persona.
- Rama por defecto: `develop`. Proteger `main` y `develop`: exigir PR, checks en verde, sin push directo ni force push.

## 14. Trabajo con Claude Code

| Agente | Modelo | Qué hace | Carpeta |
| --- | --- | --- | --- |
| Directora (sesión principal) | Opus 5.5 | Plan, contratos, reparto, revisión y unión | `docs/` |
| bdd | Sonnet 5.5 | Migraciones, vistas, índices, datos de prueba | `backend/migraciones/` |
| backend | Sonnet 5.5 | Endpoints, services, repositories, pruebas | `backend/app/`, `backend/tests/` |
| frontend | Sonnet 5.5 | Pantallas por rol, componentes, pruebas | `frontend/` |
| infra | Sonnet 5.5 | `template.yaml`, IAM, VPC, OIDC, SES | `infra/` |
| ia | Sonnet 5.5 | Gemma 4, RAG, embeddings, escalado por correo | `modelo-ia/`, `backend/app/ia/` |
| devops | Haiku | pre-commit, Actions, Docker Compose, Makefile | `.github/`, raíz |
| revisor | Opus 5.5 | Auditoría de solo lectura | ninguna |

**Fable** se usa una sola vez, al final, para una auditoría de seguridad y pulido general (está disponible hasta el 16 de noviembre de 2026; después, la hace el revisor con Opus). Máximo 2 subagentes a la vez.

## 15. Diseño del Frontend

Referencia de estructura: plantilla DreamsPOS de Figma. Paleta propia 60/30/10 (Coconut Milk, Faded Denim, Lacquer Red) en `docs/diseno/tokens.md`. Las pantallas de referencia van como imágenes `ref-*.png` en `docs/diseno/pantallas/`. La directora crea el mapa de pantallas con sus RF y endpoints. El agente frontend construye primero la base visual, luego las pantallas con mocks y después se conecta a la API real.

## 16. Pendientes de la Autora

- Exportar las pantallas de referencia de Figma a `docs/diseno/pantallas/`.
- Redactar el contenido del manual del postulante (Etapa 3).
- Crear el repositorio en GitHub, proteger las ramas y desactivar el workflow de Deploy hasta la Etapa 2.
- Etapa 2: configurar OIDC y roles en AWS, entornos `dev` y `prod` en GitHub.
- Etapa 3: comprar un dominio propio para SES.
