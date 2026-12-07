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

## Colores (paleta "Jazmín", 60/30/10)
Inspirada en referencias de la autora: afiche de jazmín (papel crema, verde bosque, salvia), nenúfares de Monet
(azul) y lirio rojo (solo alertas). Reemplaza a Coconut Milk / Faded Denim / Lacquer Red (diciembre 2026).

| Rol | Token | HEX | Uso |
|---|---|---|---|
| Principal 60% | `papel` | #F2ECDF | Fondo de la app |
| Secundario 30% | `bosque` | #2D4535 | Barra lateral, íconos, barras de avance |
| Secundario claro | `salvia` | #B5C4AA | Encabezados de tabla, selección de texto |
| Acento 10% | `monet` | #2B5A87 (hover `monet-oscuro` #21476B) | Botón principal, foco, enlace activo |
| Texto | `tinta` | #1F2A24 | Texto principal |
| Superficie | `white` | #FFFDF8 | Tarjetas sobre el fondo |

Contraste (WCAG): tinta/papel 12.6 · papel/bosque 8.9 · blanco/monet 7.1 · tinta/salvia 8.1 · tinta 70 % sobre papel 5.2.
El texto secundario usa como mínimo `text-tinta/70` (al 60 % no llega a 4.5:1).

## Semáforo de riesgo (colores propios, separados del acento)
Verde #2E7D32, Ámbar #B26A00, Rojo #B3261E. Siempre con icono y texto ("Riesgo alto"), nunca solo color.
El rojo ya no es color de marca: aparece solo en alertas y riesgo alto.

## Movimiento
- Curva `--ease-salida` (cubic-bezier(0.16, 1, 0.3, 1)). Entrada de pantalla `animate-entrar` (320 ms, sube 6 px);
  diálogos `animate-aparecer` (200 ms, escala 0.97 → 1) con velo verde y desenfoque leve.
- Barra lateral: se oculta a una franja de íconos con animación de ancho (300 ms); el texto se desvanece.
- Botones: transición de color y leve compresión al pulsar. Barras de avance animan su ancho.
- `prefers-reduced-motion: reduce` desactiva todas las animaciones.

## Reglas
- Texto claro (`papel` o blanco) sobre `bosque` y `monet`. Sobre `salvia` usar `tinta`.
- No se usa una barra de color a un solo lado como indicador de estado activo: se usa fondo completo.
- Radios de 12 a 16 px, tarjetas con sombra suave.
- Estructura tomada de la plantilla: barra lateral con grupos, tarjetas de resumen, tablas con filtros y paginación, formularios en tarjetas, gráficos de reportes.
- Responsive: barra lateral fija en laptop grande, colapsable en laptop chica, menú hamburguesa en pantalla angosta.
