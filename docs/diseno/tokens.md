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

## Colores (paleta "Marino y menta", 60/30/10)
Sobria y clara, con referencia en paneles administrativos (WellNest, Figma Community). Reemplaza a
Coconut Milk / Faded Denim / Lacquer Red (diciembre 2026). Los tokens tienen nombre de función, no de color:
cambiar la paleta es editar `src/index.css`.

| Rol | Token | HEX | Uso |
|---|---|---|---|
| Principal 60% | `fondo` | #F4F6F8 | Fondo de la app, tarjeta del usuario, filas al pasar el mouse |
| Superficie | `white` | #FFFFFF | Tarjetas y barra lateral |
| Secundario 30% | `marca` | #1B3A5C | Logo, íconos, barras de los gráficos, panel del login |
| Resalte | `menta` | #D4EFEB | Ítem activo del menú, círculos de íconos, selección de texto |
| Secundario claro | `suave` | #EDF1F4 | Encabezados de tabla, fondo de barras y esqueletos |
| Acento 10% | `accion` | #1B3A5C (hover `accion-oscuro` #122A44) | Botón principal, foco, enlaces |
| Texto | `tinta` | #172433 | Texto principal |

Contraste (WCAG): tinta/fondo 14.5 · blanco/marca 11.6 · marca/menta 9.6 · tinta/suave 13.8 · tinta 70 % sobre blanco 5.8.
El texto secundario usa como mínimo `text-tinta/70` (al 60 % no llega a 4.5:1).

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
