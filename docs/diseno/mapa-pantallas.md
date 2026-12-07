# Mapa de Pantallas

> **Aviso (02/12/2026).** Este mapa viene del diseño anterior (monolito). Se usa para la estructura visual, rutas y responsive. Las columnas "RF" y "Endpoints" son solo referencia: los endpoints vigentes están en `contracts/openapi/` y las convenciones en `MASTER_PLAN.md §5`. Las pantallas fuera del alcance del `MASTER_PLAN.md §1` (por ejemplo, el manual del bot) no se construyen. Si hay contradicción, manda el `MASTER_PLAN.md`.

Fuente de verdad para el agente frontend. Cada pantalla lista su rol, ruta, requerimientos (RF), endpoints de `docs/openapi.yaml`, referencia de Figma y comportamiento responsive. Colores y reglas visuales: `docs/diseno/tokens.md`.

Fecha: 15/11/2026. Revisado contra Figma: **sí**, las 6 pantallas de referencia se leyeron con las herramientas de Figma el 15/11/2026 (solo esos nodos, no el archivo completo).

## 1. Referencias de Figma (plantilla DreamsPOS, solo estructura)

De la plantilla se toma **solo la estructura** (disposición, jerarquía, componentes). Los colores, textos, íconos de marca y fotos de la plantilla **no** se copian: se reemplazan por la paleta propia y contenido del sistema.

| Código | Pantalla de referencia | Nodo de Figma | Qué se toma |
| --- | --- | --- | --- |
| REF-DASH | Dashboard | [9-32524](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=9-32524) | Encabezado con saludo y selector de rango de fechas a la derecha; aviso descartable bajo el título; fila de 4 tarjetas de resumen grandes y otra fila de 4 tarjetas pequeñas (número, ícono, variación y "Ver todo"); gráfico de barras con selector de periodo (1D, 1S, 1M, 3M, 6M, 1A); bloque de "información general" con contadores y un gráfico de anillo; cuadrícula de 3 tarjetas con listas cortas (ícono o avatar, nombre, dato y etiqueta de estado); tabla de transacciones recientes con pestañas; mapa de calor por día y hora. |
| REF-PERS | Lista de personas | [5014-310581](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=5014-310581) | Título con migas de pan; a la derecha botones de exportar PDF y Excel, refrescar, contraer y botón principal "Agregar"; tarjeta con buscador a la izquierda y filtro "Estado" a la derecha; tabla con casilla de selección, código ordenable, avatar con nombre, correo, teléfono, país, etiqueta de estado y 3 acciones por fila (ver, editar, eliminar); pie con "filas por página" y paginación numerada. |
| REF-LIST | Lista de cursos y programas | [95-7270](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=95-7270) | Igual que REF-PERS pero con dos filtros desplegables (categoría y marca), dos botones a la derecha ("Agregar" principal e "Importar" secundario oscuro) y columna "Creado por" con avatar. |
| REF-FORM | Formulario | [149-78515](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=149-78515) | Título con migas y botón "Volver" a la derecha; formulario dividido en tarjetas plegables por sección (encabezado con ícono y flecha); campos en 2 columnas (3 en la sección de precios); obligatorios marcados con asterisco; campo de texto enriquecido con barra de herramientas; zona de carga de archivo con borde punteado; casillas para mostrar campos opcionales; botones "Cancelar" (secundario) y "Guardar" (principal) alineados a la derecha al final. |
| REF-REP | Reportes | [238-238987](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=238-238987) | 4 tarjetas de resumen con variación respecto al periodo anterior; tarjeta de filtros en una fila (rango de fechas y 2 desplegables) con botón "Generar reporte" al final; tarjeta de resultados con botones PDF, Excel e imprimir; tabla con columnas ordenables y paginación. |
| REF-LOGIN | Login | [5014-321968](https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=5014-321968) | Pantalla dividida: a la izquierda logo, título, subtítulo, campos correo y contraseña (con ícono para mostrarla), "Recordarme" y "¿Olvidaste tu contraseña?", botón principal de ancho completo, enlace "Crear cuenta", separador "O" y botones de proveedores externos; a la derecha una imagen grande con esquinas redondeadas. |

**Estructura común de la plantilla** (todas menos el login): barra lateral con grupos titulados (por ejemplo "Main", "Inventory") e ítems con ícono; elemento activo resaltado; botón para contraer la barra; barra superior con buscador, botones de acción, notificaciones y avatar; contenido sobre fondo claro en tarjetas blancas con radio y sombra suave; pie con copyright.

### Traducción a la paleta propia

| En la plantilla | En este sistema |
| --- | --- |
| Botón principal naranja | Lacquer Red `#E5262A` con texto blanco |
| Fondo gris claro del contenido | Coconut Milk `#F2ECE1` |
| Barra lateral blanca | Faded Denim `#7C93B0` con texto Tinta `#1F2937` (nunca blanco: no cumple AA) |
| Ítem activo naranja | Fondo Coconut Milk, barra indicadora Lacquer Red a la izquierda y texto Tinta en negrita |
| Encabezado de tabla gris | Faded Denim con texto Tinta |
| Botón secundario azul oscuro | Botón con borde Tinta y fondo blanco |
| Etiquetas verdes "Active" | Etiquetas de estado con ícono y texto; para riesgo, el componente `Semaforo` |
| Tarjetas de resumen de colores (naranja, azul, verde) | Tarjetas blancas con ícono en círculo Faded Denim; solo una tarjeta destacada puede usar Lacquer Red |
| Botones Facebook, Google, Apple del login | Un solo botón "Entrar con Microsoft" (D-02) |
| Foto del login | Color Faded Denim liso (D-28) hasta tener una imagen propia con derechos de uso |

### Hallazgo de accesibilidad en la paleta

El ámbar del semáforo `#B26A00` sobre blanco da un contraste aproximado de 4,2:1: **no cumple AA para texto normal** (pide 4,5:1), aunque sí para íconos y texto grande (3:1). Propuesta: usar el ámbar solo como fondo de la etiqueta o del ícono, con el texto "Riesgo medio" en Tinta. Verde `#2E7D32` (≈5,1:1) y rojo `#C62828` (≈5,6:1) sí cumplen. Decidido en D-26: ámbar como fondo, texto en Tinta.

## 2. Estructura general (layout)

| Elemento | Comportamiento |
| --- | --- |
| Barra lateral | Grupos por rol. Si el usuario tiene varios roles, un grupo por rol. |
| Barra superior | Botón de menú (en pantallas angostas), nombre de la pantalla, campana de notificaciones (Etapa 2), avatar con menú (perfil, cerrar sesión). |
| Contenido | Contenedor centrado con `max-w-screen-2xl`, márgenes laterales fluidos. |
| Chatbot flotante | Botón redondo abajo a la derecha en las pantallas del postulante (Etapa 3). En celular abre a pantalla completa; en laptop, panel de 360 a 420 px de ancho que no tapa los botones principales. |

### Comportamiento responsive común

Rangos de `docs/buenas-practicas.md`. Tailwind trae `lg` = 1024 y `xl` = 1280, pero no 1366, así que el frontend define un breakpoint propio `laptop: '1366px'`.

| Rango | Barra lateral | Tablas | Formularios | Tarjetas de resumen |
| --- | --- | --- | --- | --- |
| Celular (320–639) | Oculta; menú hamburguesa que abre un panel sobre el contenido | Cada fila se convierte en tarjeta (dato principal arriba, acciones al final) | 1 columna | 1 por fila |
| Tablet (640–1023) | Oculta; hamburguesa | Tabla con columnas prioritarias y scroll horizontal propio de la tabla | 1 o 2 columnas | 2 por fila |
| Laptop pequeña (1024–1365, incluye 1280×720, 1366×768 y 1920×1080 al 150%) | Colapsable: desde 1280 px arranca expandida y por debajo solo con íconos (texto en `title` y `aria-label`); el botón la expande o contrae y la elección se recuerda | Columnas prioritarias; las secundarias se ven en "Ver" | 2 columnas | 4 por fila si caben, si no 2 |
| Laptop grande (1366–1919) | Fija y expandida | Todas las columnas | 2 columnas (3 en secciones cortas) | 4 por fila |
| Pantallas anchas (≥1920) | Fija | Igual que laptop grande, con ancho máximo | Igual, con ancho máximo | Igual, centrado |
| Ventana redimensionada | Los cambios ocurren solo al cruzar un rango, sin saltos ni contenido cortado; la tipografía escala con `clamp()` | Nunca scroll horizontal de la página; solo dentro de la tabla | Los campos se acomodan con Grid | Grid con `minmax()` |
| Zoom 200% | Se comporta como el rango equivalente (1366 al 200% = 683 px, es decir tablet) | Igual | Igual | Igual |

En cada pantalla abajo solo se anotan las **diferencias** respecto a esta tabla.

Toda pantalla tiene los 4 estados: cargando (esqueleto), vacío (mensaje y acción sugerida), error (mensaje claro en español y botón "Reintentar") y con datos.

## 3. Pantallas públicas

| Pantalla | Ruta | RF | Endpoints | Figma | Responsive |
| --- | --- | --- | --- | --- | --- |
| Login | `/login` | RF-09 | Cognito managed login con Microsoft, Google y cuentas demo, también en desarrollo local. No existe login de desarrollo sin Cognito (MASTER_PLAN §7) | REF-LOGIN | Celular y tablet: solo la columna del formulario, sin imagen. Laptop pequeña: 2 columnas 50/50. Laptop grande: formulario de ancho máximo ~440 px centrado en su mitad. |
| FAQ pública | `/faq` | RF-39 (lectura), D-09 | `GET /faq` (sin token) | Sin referencia directa (D-27): usa la tarjeta de filtros de REF-REP (categoría, programa y búsqueda) y debajo preguntas en acordeón | Filtros apilados en celular; en una fila desde laptop pequeña. |

## 4. Pantallas por rol

### Postulante

| Pantalla | Ruta | RF | Endpoints | Figma | Responsive (diferencias) |
| --- | --- | --- | --- | --- | --- |
| Consentimiento de datos | `/consentimiento` (aparece al primer ingreso, si cambia la versión o si lo retiró) | D-10, D-22, RNF-08 | `GET /me`, `POST /me/consentimiento` | Tarjeta de REF-FORM con el texto, una casilla obligatoria y, si `pendiente_revision_legal` es verdadero, la etiqueta "Texto pendiente de revisión legal de la universidad" | Texto con scroll propio; botón fijo abajo en celular. |
| Mi avance | `/postulante/avance` | RF-16, RF-28 | `GET /me/avance` | REF-DASH (tarjetas de resumen: avance %, actividades aprobadas, días restantes, estado de riesgo con `Semaforo`; barra de progreso; lista corta de próximas fechas) | Celular: tarjetas en 1 columna con el semáforo primero. |
| Inscripción | `/postulante/inscripcion` | RF-12, D-20 | `GET /programas/disponibles`, `POST /me/programas`, `POST /inscripciones` | REF-LIST en dos pasos: 1) programas con convocatoria abierta y botón "Elegir este programa"; 2) cursos que el coordinador le asignó, con botón "Inscribirme". Mientras no haya asignación: estado vacío "Tu coordinador te asignará un curso" | Celular: tarjetas. Confirmación antes de elegir programa y antes de inscribirse. |
| Mis actividades | `/postulante/actividades` | RF-13, RF-14, RF-15 | `GET /me/avance` (incluye actividades y última evidencia) | REF-LIST (columnas: actividad, tipo, ponderación, fecha límite, estado de evidencia, observación, acción "Subir" o "Volver a subir") | Columnas prioritarias en laptop pequeña: actividad, fecha límite, estado y acción. |
| Subir evidencia | `/postulante/actividades/:actividadId/evidencia` | RF-14, RF-15, RNF-03 | `POST /evidencias/upload-url`, `POST /evidencias` | REF-FORM (zona de carga punteada, comentario, versión anterior y su observación si fue rechazada) | 1 columna en celular. Componente `SubirArchivo`: solo PDF o ZIP, máximo según parámetro, barra de progreso. |
| Mis documentos | `/postulante/documentos` | RF-11, D-21 | `POST /me/documentos/upload-url`, `POST /me/documentos`, `GET /me/documentos` | REF-LIST (una fila por tipo de documento con estado y acción "Subir" o "Reemplazar"; la carta de recomendación aparece tantas veces como diga el parámetro, 2 por defecto) | Celular: tarjetas. |
| Perfil | `/postulante/perfil` | RF-10, RNF-08, D-22 | `GET /me`, `PUT /me/perfil`, `POST /me/consentimiento/revocacion` | REF-FORM (secciones "Datos personales" y "Formación y experiencia"; sección "Mis datos y consentimiento" con la versión aceptada y el botón "Retirar consentimiento" con confirmación que explica sus efectos) | 2 columnas desde laptop pequeña. |
| Manual del postulante | `/manual` | RF-40 | `GET /conocimiento/manual` | Sin referencia directa: índice de secciones a la izquierda y texto a la derecha | Celular: índice como desplegable arriba. Solo secciones publicadas (D-33). |
| Chatbot flotante | Componente en todas las rutas del postulante | RF-41 a RF-46 | `POST /chat/conversaciones`, `POST /chat/conversaciones/{id}/mensajes`, `PATCH /chat/mensajes/{id}/feedback` | Sin referencia: panel con mensajes, fuentes debajo de cada respuesta, botones "útil" y "no útil" | Ver sección 2. Sin referencia de Figma (D-27). |

### Tutor

| Pantalla | Ruta | RF | Endpoints | Figma | Responsive (diferencias) |
| --- | --- | --- | --- | --- | --- |
| Mis postulantes | `/tutor/postulantes` | RF-17, RF-28 | `GET /tutor/postulantes` | REF-PERS (avatar y nombre, programa, curso, avance %, días restantes, `Semaforo`, último seguimiento; filtro por riesgo y búsqueda) | Columnas prioritarias en laptop pequeña: nombre, avance, semáforo, acción. |
| Ficha del postulante | `/tutor/postulantes/:inscripcionId` | RF-18, RF-19, RF-29 | `GET /inscripciones/{id}/ficha`, `GET /inscripciones/{id}/evidencias`, `GET /evidencias/{id}/descarga`, `PATCH /evidencias/{id}/revision`, `GET /inscripciones/{id}/seguimientos`, `GET /inscripciones/{id}/historial` | Cabecera con tarjetas de REF-DASH (avance, riesgo, días restantes) y pestañas Datos, Actividades, Evidencias, Seguimientos, Historial. Pestañas: sin referencia directa (usar las de "Recent Transactions" de REF-DASH). Historial: componente `Timeline` | Celular: pestañas con scroll horizontal propio o desplegable. Revisión de evidencia en un diálogo con observación obligatoria al rechazar. |
| Formulario de seguimiento | `/tutor/postulantes/:inscripcionId/seguimientos/nuevo` y `/tutor/seguimientos/:id` | RF-20, RF-21, RF-22, RF-23 | `POST /inscripciones/{id}/seguimientos`, `PATCH /seguimientos/{id}`, `POST /seguimientos/{id}/evidencias/upload-url` (D-32), `POST /seguimientos/{id}/evidencias` | REF-FORM (secciones: "Contacto" con fecha, hora y tipo; "Resultado" con acción realizada, resultado, observaciones, recomendaciones; "Compromisos" con lista dinámica; "Próxima acción"; "Respuesta del postulante y estado del caso"; "Adjuntos") | El número del seguimiento lo asigna el sistema y se muestra solo después de guardar. |
| Evidencias por revisar | `/tutor/evidencias` | RF-19 | `GET /evidencias?estado_evidencia=EN_REVISION` (D-23) | REF-LIST (postulante, actividad, versión, fecha de carga, acción "Revisar") | Celular: tarjetas. |

### Coordinador

| Pantalla | Ruta | RF | Endpoints | Figma | Responsive (diferencias) |
| --- | --- | --- | --- | --- | --- |
| Dashboard | `/dashboard` | RF-28, RF-31, RF-32 | `GET /dashboard/indicadores` | REF-DASH (tarjetas: postulantes, cursos activos, aprobados, en riesgo, % de cumplimiento, evidencias pendientes, seguimientos; gráfico de distribución de riesgo; filtros programa, convocatoria, tutor y fechas en el lugar del selector de fechas) | Laptop pequeña: gráficos en 1 columna bajo las tarjetas. Celular: filtros en un panel desplegable. |
| Programas | `/coordinador/programas` | RF-01 (solo lectura de sus programas, D-19) | `GET /programas` | REF-LIST | — |
| Convocatorias | `/coordinador/programas/:programaId/convocatorias` y formulario `/…/nueva`, `/coordinador/convocatorias/:id/editar` | RF-02, RF-03 | `GET/POST /programas/{id}/convocatorias`, `PUT /convocatorias/{id}` | REF-LIST + REF-FORM (fechas de inicio y cierre, avance mínimo de aprobación) | — |
| Cursos | `/coordinador/convocatorias/:convocatoriaId/cursos` y formulario | RF-04, RF-07 | `GET/POST /convocatorias/{id}/cursos`, `PUT /cursos/{id}` | REF-LIST + REF-FORM (nombre, descripción, fecha límite, estado borrador, publicado o archivado) | — |
| Actividades y ponderaciones | `/coordinador/cursos/:cursoId/actividades` | RF-05, RF-06, RF-07 | `GET/POST /cursos/{id}/actividades`, `PUT/DELETE /actividades/{id}`, `PUT /cursos/{id}/ponderaciones`, `PUT /cursos/{id}` (publicar) | REF-LIST con **validador de ponderaciones**: barra fija que muestra la suma actual y lo que falta para 100; el botón "Publicar curso" se desactiva si no suma 100 (el backend valida igual) | Celular: el validador queda fijo abajo de la pantalla. |
| Postulantes y asignación de cursos | `/coordinador/programas/:programaId/postulantes` | RF-12, D-20 | `GET /programas/{id}/postulantes`, `POST /cursos/{id}/asignaciones`, `DELETE /cursos/{id}/asignaciones/{postulante_id}`, `POST /inscripciones` (caso especial) | REF-PERS (postulante, fecha de postulación, cursos asignados, estado de inscripción; acciones "Asignar curso" en diálogo y "Inscribir en su nombre" con motivo obligatorio y aviso de que queda en la bitácora) | Columnas prioritarias en laptop pequeña: nombre, cursos asignados, acción. |
| Asignación de tutores | `/coordinador/inscripciones` | RF-08, RF-17 | `GET /inscripciones`, `PUT /inscripciones/{id}/tutor`, `GET /usuarios?rol=TUTOR` (D-25) | REF-PERS (postulante, curso, tutor actual, semáforo; acción "Asignar tutor" en diálogo) | — |
| Reportes | `/reportes` | RF-33, RF-34, RF-35 | `POST /reportes`, `GET /reportes/{job_id}` | REF-REP (filtros, tipo de reporte, formato; la tabla muestra los reportes pedidos en esta sesión con su estado, consultado con `GET /reportes/{job_id}`, y el enlace de descarga cuando está listo) | Filtros apilados en celular. |
| Gestión de FAQ | `/coordinador/faq` | RF-39, RF-46 | `GET /faq`, `POST /faq`, `PUT /faq/{id}`, `DELETE /faq/{id}`, `PATCH /faq/{id}/revisar` | REF-LIST + REF-FORM (filtro por categoría, programa y estado borrador o publicada) | — |
| Gestión del manual | `/coordinador/manual` | RF-40 | `GET /conocimiento/manual`, `POST /conocimiento/manual`, `PUT /conocimiento/manual/{id}` | REF-FORM (editor de texto por sección, orden y versión) | Editor a ancho completo en todas las medidas. |
| Consultas escaladas | `/coordinador/consultas` | RF-44, RF-46 | `GET /consultas-escaladas`, `PATCH /faq/{id}/revisar` | REF-LIST (código CONS-000128, pregunta representativa, cantidad de postulantes agrupados, estado, fechas; acción "Revisar FAQ generada") | — |

### Administrador

| Pantalla | Ruta | RF | Endpoints | Figma | Responsive (diferencias) |
| --- | --- | --- | --- | --- | --- |
| Programas y coordinadores | `/admin/programas` | RF-01, D-08, D-19 | `GET/POST /programas`, `GET/PUT/DELETE /programas/{id}`, `PUT /programas/{id}/coordinadores` | REF-LIST + REF-FORM | — |
| Usuarios y roles | `/admin/usuarios` | RF-36 | `GET/POST /usuarios`, `PUT /usuarios/{id}`, `PUT /usuarios/{id}/roles` | REF-PERS + REF-FORM (roles como casillas, un usuario puede tener varios) | — |
| Parámetros | `/admin/parametros` | RF-37, RF-46 | `GET /parametros`, `PUT /parametros` (lote de clave y valor), `POST /chat/conocimiento/reindexar` | REF-LIST con edición en línea según tipo de dato (entero, decimal, texto, sí/no) | Celular: tarjetas. |
| Bitácora de auditoría | `/admin/auditoria` | RF-30, RF-38 | `GET /auditoria` | REF-REP (filtros usuario, entidad, acción y fechas; tabla de solo lectura con valor anterior y nuevo en un diálogo) | Celular: tarjetas; los JSON en un diálogo de pantalla completa. |
| Dashboard y reportes | `/dashboard`, `/reportes` | RF-31 a RF-35 | Igual que el coordinador, con alcance global | REF-DASH, REF-REP | — |

## 5. Componentes comunes

| Componente | Dónde | Reglas |
| --- | --- | --- |
| `Semaforo` | Listas, ficha, dashboard, reportes | Color + ícono + texto ("Riesgo alto"). Nunca solo color. |
| `TablaPaginada` | Todas las listas | Paginación del servidor (`page`, `size`; respuesta `{ items, page, size, total }`, MASTER_PLAN §5), ordenamiento, se convierte en tarjetas en celular. |
| `SubirArchivo` | Evidencias, documentos, adjuntos | URL prefirmada, PDF o ZIP, tamaño máximo desde parámetros, progreso, errores claros. |
| `Timeline` | Historial de la ficha | Orden cronológico, ícono por tipo de evento. |
| `ChatBot` | Postulante | Texto del bot limpiado contra XSS antes de mostrarse. |
| `ConfirmarAccion` | Eliminar, rechazar, publicar | Diálogo accesible con foco atrapado y tecla Escape. |

## 6. Preguntas respondidas

Todas las preguntas de este mapa (P-01 a P-08 y P-12) quedaron respondidas el 15/11/2026. Ver `docs/decisiones.md`:

| Pregunta | Decisión |
| --- | --- |
| P-01 Programas y coordinadores | D-19: el administrador crea programas y asigna coordinadores; el coordinador gestiona convocatorias y cursos de sus programas. |
| P-02 Quién inscribe | D-20: el postulante elige programa, el coordinador le asigna el curso y el postulante se inscribe; el coordinador puede inscribirlo con motivo en casos especiales. |
| P-03 Evidencias por revisar | D-23 |
| P-04 Aceptar consentimiento | D-24 |
| P-05 Lista de tutores | D-25 |
| P-06 Contraste del ámbar | D-26 |
| P-07 Pantallas sin referencia | D-27 |
| P-08 Imagen del login | D-28 |
| P-12 Adjuntos de seguimiento | D-32 |
