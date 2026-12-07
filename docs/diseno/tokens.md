# Tokens de diseño

Plantilla de referencia (solo estructura, no colores): DreamsPOS en Figma
https://www.figma.com/design/JO3QjoV3AspEyUQL3qe7Qh/DreamsPOS
Son pantallas de referencia exportadas como imagen en docs/diseno/pantallas/ (ref-*.png).

Pantallas de referencia en Figma (copia de la autora). Usar SOLO estas, nunca el archivo completo (es enorme):
- Dashboard (tarjetas de resumen, gráficos, tablas y calendario): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=9-32524
- Lista de personas (postulantes, tutores, coordinadores) (tabla con filtros, búsqueda y paginación): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=5014-310581
- Lista de cursos y programas (tabla con filtros y acciones por fila): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=95-7270
- Formulario (crear curso, actividad, programa) (formulario en tarjetas con secciones): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=149-78515
- Reportes (filtros, gráficos y tabla de resultados): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=238-238987
- Login (pantalla de inicio de sesión): https://www.figma.com/design/zA9kNGD3cM999BzwgqcOqP/DreamsPOS?node-id=5014-321968
Si hace falta otra pantalla, pedirle a la autora el enlace.

## Colores (paleta institucional UIDE)
Fuente: LINEAMIENTOS_MARCA_UIDE_24 (manual de marca para externos). Reemplaza a "Marino y menta" (diciembre 2026).
Los tokens tienen nombre de función, no de color: cambiar la paleta es editar `src/index.css`.

| Rol | Token | HEX | Uso |
|---|---|---|---|
| Fondo | `fondo` | #F5F5F7 | Fondo de la app, filas al pasar el mouse |
| Superficie | `white` | #FFFFFF | Tarjetas y barra lateral |
| Identidad | `marca` | #910048 (granate, Pantone 221 C) | Marca "S", ítem activo del menú, panel del login, íconos de estado vacío |
| Resalte | `realce` | #F7E8EF | Fondo del ítem activo, círculos de íconos, selección de texto |
| Acción | `accion` | #910048 (granate; hover `accion-oscuro` #6E0036) | Botón principal, foco, enlaces, casillas |
| Datos | `dato` | #002D72 (azul, Pantone 288 C) | Barras de avance y de cumplimiento |
| Detalle | `oro` | #EAAA00 (Pantone 124 C) | Solo decorativo (punto de la marca, trazo del login). Nunca texto: 2.0:1 sobre blanco |
| Secundario claro | `suave` | #EBECF0 | Encabezados de tabla, fondo de barras y esqueletos |
| Texto | `tinta` | #1C1F2A | Texto principal y bordes (`tinta/10`) |

Contraste (WCAG): blanco/marca 9.1 · blanco/accion 9.1 · blanco/dato 13.0 · marca/realce 7.7 · tinta/fondo 15.1 · tinta/suave 13.9.
El texto secundario usa como mínimo `text-tinta/70`.

Tipografía: Source Sans 3 (`@fontsource-variable/source-sans-3`, empaquetada, sin CDN), la del manual.
Logo UIDE (`src/assets/uide/logo-granate.png`): extraído en alta resolución de material oficial entregado por
la autora; versión blanca y otras fotos guardadas en `docs/diseno/fotos-uide/`. Sin deformar, inclinar ni cambiar
colores; el relieve 3D nunca se aplica al logo. Si Marketing entrega el SVG oficial, reemplazar el PNG.
Login: una sola foto institucional HD (`src/assets/uide/laboratorio.webp`, 2752×1536, fuente: uide.edu.ec,
`innovacion_uide.webp`) de fondo a la derecha, fundida hacia el blanco con máscara y velo granate abajo;
acercamiento muy lento (se detiene con "reducir movimiento"). Todo el contenido va a la izquierda en tarjetas de
vidrio para no tapar a la persona de la foto. En móvil la foto queda tenue (25 %) detrás del contenido.
Otras fotos HD de uide.edu.ec (`uide-matriz`, `internacionalizacion-uide`, `calidad-uide`) y las entregadas por
la autora quedan en `docs/diseno/fotos-uide/` para uso futuro.

## Chips de estado (`src/shared/ui/tonos.ts`)
Fondo tenue al 10 %, borde fino y texto oscuro del mismo tono: `ok` (#1E6B26), `aviso` (#7A4600), `error` (#A11F18),
`neutro`. Todos ≥4.5:1. Se usan en el semáforo, evidencias, documentos, seguimientos y bitácora.

## Semáforo de riesgo (colores propios, separados del acento)
Verde #2E7D32, Ámbar #B26A00, Rojo #B3261E. Siempre con icono y texto ("Riesgo alto"), nunca solo color.
El rojo ya no es color de marca: aparece solo en alertas y riesgo alto.

## Movimiento
- Curva `--ease-salida` (cubic-bezier(0.16, 1, 0.3, 1)). Entrada de pantalla `animate-entrar` (320 ms, sube 6 px);
  diálogos `animate-aparecer` (200 ms, escala 0.97 → 1) con velo oscuro y desenfoque leve.
- Barra lateral flotante (panel blanco redondeado): se oculta a una franja de íconos con el botón redondo del borde (300 ms); el texto se desvanece.
- Botones: transición de color y leve compresión al pulsar. Barras de avance animan su ancho.
- `prefers-reduced-motion: reduce` desactiva todas las animaciones.

## Reglas
- Texto blanco sobre `marca` y `accion`. Sobre `menta` usar `marca`; sobre `suave`, `tinta`.
- No se usa una barra de color a un solo lado como indicador de estado activo: se usa fondo completo.
- Radios de 12 a 16 px, tarjetas con sombra suave.
- Estructura tomada de la plantilla: barra lateral con grupos, tarjetas de resumen, tablas con filtros y paginación, formularios en tarjetas, gráficos de reportes.
- Responsive: barra lateral fija en laptop grande, colapsable en laptop chica, menú hamburguesa en pantalla angosta.

## Gráficos del dashboard
- Dona "Distribución del riesgo": colores del semáforo con ícono y texto en la leyenda (que también sirve de tabla);
  al pasar el mouse se resalta el nivel y el centro muestra su cantidad.
- Barras "Cumplimiento por curso": un solo tono (`marca`), valor rotulado al final, sin eje doble.
- "Actividad reciente": últimos 6 registros de la bitácora con nombre legible y tiempo relativo.
