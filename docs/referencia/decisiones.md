# Registro de Decisiones

Este archivo manda sobre la especificación cuando hay contradicción (ver `CLAUDE.md`). Cada decisión lleva fecha, qué se decidió y por qué. Si una decisión cambia, no se borra: se agrega una nueva que la reemplaza y se marca la anterior como "Reemplazada por D-xx".

Estados posibles: **Vigente**, **Reemplazada**, **Pendiente** (necesita respuesta de la autora).

## Decisiones cerradas de la especificación

Tomadas por la autora en la especificación versión 2 (`docs/especificacion.md`, sección 2) el 14/11/2026. Registradas aquí el 15/11/2026.

| ID | Fecha | Decisión | Por qué | Estado |
| --- | --- | --- | --- | --- |
| D-01 | 14/11/2026 | El backend es serverless: FastAPI corre dentro de AWS Lambda usando el adaptador Mangum. | Solo se paga cuando alguien usa el sistema y no hay servidores que mantener ni actualizar. | Vigente |
| D-02 | 14/11/2026 | El inicio de sesión usa Amazon Cognito con dos opciones: cuenta de Microsoft Entra ID y correo con contraseña. Si el sistema pasa a producción con la universidad, queda solo Microsoft. | Permite probar el sistema sin depender de que la universidad entregue cuentas institucionales. | Vigente |
| D-03 | 14/11/2026 | En desarrollo local no se usa Cognito: hay usuarios de prueba que entran con un token de desarrollo, que solo funciona cuando el entorno es `dev`. | Así el proyecto corre en cualquier computadora sin cuenta de AWS. El token nunca debe aceptarse fuera de `dev`. | Vigente |
| D-04 | 14/11/2026 | El modelo Gemma 4 E4B corre con Ollama en la computadora durante el desarrollo. En demo y producción corre en una EC2 con GPU que se apaga fuera de horario con EventBridge Scheduler. | Controla el costo: una GPU encendida todo el día es lo más caro de la arquitectura. | Vigente |
| D-05 | 14/11/2026 | En desarrollo, los correos que responde el coordinador se simulan con archivos de correo de prueba. El dominio propio para recibir correo con SES se compra en la Etapa 3. | No bloquea el desarrollo mientras no exista el dominio. | Vigente |
| D-06 | 14/11/2026 | Se confirman las aclaraciones al enunciado de la sección 3 de la especificación: "plataforma" significa curso, "plazo máximo" es la fecha límite del certificado, las ponderaciones suman 100% por curso, aprobar exige avance mínimo de 70% y todas las obligatorias aprobadas, y las evidencias las aprueba el tutor o el coordinador. También las definiciones de riesgo de esa sección. | Cierra las dudas del enunciado original con una sola interpretación para todo el equipo. | Vigente |
| D-07 | 14/11/2026 | Todo se verifica con Docker Compose, `make verificar` y GitHub Actions, nunca solo en una computadora. La verificación válida es la de CI. | Se trabaja desde varias computadoras y lo que funciona en una sola no prueba nada. | Vigente |
| D-08 | 14/11/2026 | El administrador crea los programas y asigna coordinadores. El coordinador asigna el curso al postulante. | Cierra vacíos del enunciado sobre quién hace qué. | Vigente |
| D-09 | 14/11/2026 | La FAQ se puede leer sin iniciar sesión (solo lectura). El chatbot exige iniciar sesión. | La FAQ es información pública del proceso; el bot puede consultar datos personales del postulante. | Vigente |
| D-10 | 14/11/2026 | Se guarda el consentimiento de datos personales de cada usuario con la fecha y la versión del texto aceptado. | Lo exige la Ley Orgánica de Protección de Datos Personales de Ecuador. | Vigente |
| D-11 | 14/11/2026 | El código de una consulta escalada tiene el formato `CONS-000128` (seis dígitos con ceros a la izquierda) y el asunto del correo es `[Consulta CONS-000128]`. | Un solo formato en toda la aplicación permite reconocer la respuesta del coordinador sin ambigüedad. Nota: la sección 8, paso 5, de la especificación muestra el ejemplo antiguo `[Consulta #128]`; manda este formato. | Vigente |
| D-12 | 14/11/2026 | Se envía un solo correo por grupo de preguntas similares (agrupadas por embeddings) y como máximo uno al día por coordinador. | Evita saturar a los coordinadores con correos repetidos. | Vigente |

## Decisiones de la Fase 0

Tomadas por la directora técnica al preparar la base. No cambian ningún requisito; solo fijan detalles técnicos que la especificación deja abiertos. La autora puede revertir cualquiera.

| ID | Fecha | Decisión | Por qué | Estado |
| --- | --- | --- | --- | --- |
| D-13 | 15/11/2026 | El token de desarrollo de D-03 tiene la forma `Authorization: Bearer dev:<cognito_sub>` (por ejemplo `dev:dev-tutor`) y el backend solo lo acepta si `ENTORNO=dev` y `AUTH_DEV_HABILITADO=true`. Los usuarios de prueba se cargan con `make semillas`. | Una sola convención para backend, frontend, datos de prueba y documentación. | Vigente |
| D-14 | 15/11/2026 | El formato de error de la API es `{codigo, mensaje, detalle}` y los listados se paginan con `pagina` y `tamanio` (máximo 100) y responden `{items, total, pagina, tamanio}`. | Lo pide `docs/buenas-practicas.md`; aquí se fijan los nombres exactos que usa `docs/openapi.yaml`. | Vigente |
| D-15 | 15/11/2026 | Los datos de prueba ficticios viven en `backend/migraciones/dev/` y nunca se aplican fuera de desarrollo. Las pruebas de las migraciones viven en `backend/migraciones/pruebas/`. | Separa lo que va a producción de lo que solo sirve para programar y probar. | Vigente |
| D-16 | 15/11/2026 | El flujo de despliegue (`deploy.yml`) queda desactivado hasta la Etapa 2: solo se ejecuta a mano y además exige la variable `DEPLOY_HABILITADO=true`. | Todavía no existe la infraestructura en AWS ni el OIDC configurado. | Vigente |
| D-17 | 15/11/2026 | El avance esperado (RN-04) se limita a 100 cuando vence el plazo; la base lo exige con `CHECK (avance_esperado BETWEEN 0 AND 100)`. | Sin tope, un plazo muy vencido supera el máximo de `NUMERIC(5,2)` y rompería el cálculo diario de riesgo; además, después de la fecha límite lo esperado es tener el 100%. | Vigente |
| D-18 | 15/11/2026 | Las migraciones `V*.sql` no abren ni cierran transacciones; el runner (`scripts/migrar.sh`) aplica cada archivo y su registro en `migracion_aplicada` en una sola transacción, y falla si una migración aplicada cambió. | Garantiza que una migración nunca quede a medias ni aplicada sin registro, y que nadie edite una migración ya aplicada. | Vigente |

## Respuestas de la autora a las preguntas abiertas (15/11/2026)

| ID | Fecha | Pregunta | Decisión | Por qué | Estado |
| --- | --- | --- | --- | --- | --- |
| D-19 | 15/11/2026 | P-01 | El administrador crea, edita y desactiva los programas y asigna sus coordinadores (`PUT /programas/{id}/coordinadores`). El coordinador gestiona convocatorias y cursos solo de sus programas. Se corrige la sección 10 de la especificación. | Lo decidió la autora; coincide con D-08. | Vigente |
| D-20 | 15/11/2026 | P-02 | El postulante elige el programa al que aspira (`postulacion_programa`); el coordinador le asigna un curso (`asignacion_curso`); el postulante crea su inscripción solo sobre un curso asignado (la base lo exige con una clave foránea). En casos especiales el coordinador lo inscribe en su nombre con un motivo obligatorio (`inscripcion.inscrito_por` y `motivo_inscripcion`), y queda en la bitácora. | Lo decidió la autora. La tabla de postulación, la de asignación y sus endpoints son el diseño de la directora para cumplirlo: así el coordinador solo ve a los postulantes de sus programas. | Vigente |
| D-21 | 15/11/2026 | P-13 | Se piden 2 cartas de recomendación, configurable en el parámetro `MAX_CARTAS_RECOMENDACION`. `documento_personal` tiene un `numero` por tipo (1 para todos los tipos; hasta el máximo para las cartas). | Lo decidió la autora. | Vigente |
| D-22 | 15/11/2026 | P-15 | Texto del consentimiento versión 0.1 redactado por la autora, marcado "pendiente de revisión legal de la universidad" (`pendiente_revision_legal = TRUE`). Cuando la universidad lo apruebe, entra como versión nueva. Como el texto permite retirar el consentimiento, se registra la revocación (`consentimiento_revocacion`, `POST /me/consentimiento/revocacion`): al revocar, el sistema vuelve a pedir la aceptación antes de tratar datos personales. | Lo decidió la autora; la revocación la exige su propio texto (LOPDP). La solicitud de eliminar datos la atiende el administrador y se modela en la Etapa 2. | Vigente |

## Recomendaciones de la directora aplicadas por encargo de la autora (15/11/2026)

La autora pidió aplicar la recomendación en el resto de preguntas abiertas.

| ID | Pregunta | Decisión |
| --- | --- | --- |
| D-23 | P-03 | "Evidencias por revisar" usa `GET /evidencias?estado_evidencia=EN_REVISION`, limitado a los asignados del tutor o a los programas del coordinador. |
| D-24 | P-04 | El consentimiento se acepta con `POST /me/consentimiento`. |
| D-25 | P-05 | El coordinador puede listar tutores con `GET /usuarios?rol=TUTOR` y recibe solo id, nombres y apellidos. Para asignar cursos ve a los postulantes de sus programas con `GET /programas/{id}/postulantes`. |
| D-26 | P-06 | El ámbar del semáforo se usa como fondo de etiqueta o ícono, con texto en Tinta, porque como texto pequeño no cumple AA. |
| D-27 | P-07 | Las pantallas sin referencia de Figma (FAQ pública, manual, chatbot, pestañas de la ficha) usan las estructuras descritas en el mapa de pantallas. |
| D-28 | P-08 | El login usa un fondo liso Faded Denim hasta tener una imagen propia con derechos de uso. |
| D-29 | P-09 | La fecha límite de una actividad no puede pasar la del curso (validación del backend, 422). |
| D-30 | P-10 | "Actualizar el avance" significa subir o volver a subir una evidencia. |
| D-31 | P-11 | El riesgo se calcula por inscripción; la inactividad y los seguimientos sin respuesta se cuentan por postulante. |
| D-32 | P-12 | El tutor pide la URL para adjuntos de seguimiento con `POST /seguimientos/{id}/evidencias/upload-url`. |
| D-33 | P-14 | El bot indexa solo las secciones del manual publicadas (las FAQ en borrador sí, por RF-46). |
| D-34 | P-16 | `UMBRAL_SIMILITUD_CONSULTAS` queda en 0.85 y se calibra con EmbeddingGemma en la Etapa 3. |
| D-35 | P-17 | Inscribirse exige perfil completo y consentimiento vigente (409 `PERFIL_INCOMPLETO` o `CONSENTIMIENTO_REQUERIDO`). |
| D-36 | P-18 | Un seguimiento no puede tener fecha y hora futuras (422); lo futuro va en "próxima acción". |
| D-37 | P-19 | Si el documento tiene 10 dígitos se valida el dígito verificador de la cédula ecuatoriana; los pasaportes solo por formato. |
