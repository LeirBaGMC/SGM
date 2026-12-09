# Mejoras futuras — SGM

Este documento es la hoja de ruta para después de la exposición del 10 de diciembre de 2026. Cada punto dice:

- **qué** cambiaría;
- **por qué** conviene;
- **dónde** se toca;
- un **esfuerzo** aproximado: S (horas), M (1-3 días), L (una semana o más).

El estado actual y las limitaciones están en [CONTEXTO.md](CONTEXTO.md); los hallazgos de seguridad, en [despliegue/auditoria-2026-12-07.md](despliegue/auditoria-2026-12-07.md).

**Regla para cualquier mejora:** si toca `contracts/`, debe ser un cambio compatible (campos opcionales o eventos nuevos), con aprobación y un aumento de versión del contrato. Ver [CONTEXTO.md §8](CONTEXTO.md#8-equipo-y-reglas-de-trabajo).

## 1. Prioridad alta

| # | Mejora | Por qué | Dónde | Esfuerzo |
|---|---|---|---|---|
| 1 | **Correr las suites con base de datos en la CI.** Servicios `postgres`, `rabbitmq` y `minio` en GitHub Actions y `TEST_DATABASE_URL` por servicio | Hoy esas pruebas solo corren en local, y un cambio de backend puede romperse sin que la CI se entere | `.github/workflows/ci.yml`, `services/*/compose.test.yml` | M |
| 2 | **Publicar imágenes desde GitHub Actions con OIDC.** Rol IAM con *trust* en GitHub, sin claves | El despliegue depende de una máquina local con Docker y credenciales | `.github/workflows/`, `infrastructure/terraform/permanent` (rol OIDC), `scripts/demo-images.sh` | M |
| 3 | **Access token de 15 minutos** en lugar de 60 | Si se quita un rol, el cambio se aplica antes | `permanent/cognito.tf` (`access_token_validity`) | S |
| 4 | **Actualizar dependencias:** Zod 4 en el frontend y Prisma reciente | Cierra los avisos de `npm audit` | `frontend/`, `services/*-service/package.json` | M |
| 5 | **Subir la versión de los contratos** que recibieron cambios compatibles (reports, evidence) y llevar un registro de cambios por contrato | Trazabilidad de la API | `contracts/openapi/*.yaml` | S |
| 6 | **Pruebas E2E con Playwright** de los flujos del guion de validación, contra el compose local | Hoy la validación de punta a punta es manual | `tests/e2e/` (hoy vacía) | M |

## 2. Producto

| # | Mejora | Por qué | Dónde | Esfuerzo |
|---|---|---|---|---|
| 7 | **Chatbot con RAG.** Bedrock: Titan Embeddings para buscar y Nova Micro para responder. Usa pgvector sobre las FAQ y el manual, y escala al coordinador lo que no sabe responder | Es el único módulo opcional sin implementar. El servicio, la base, el contrato y los eventos `pregunta.pendiente.creada` y `faq.aprobada` ya existen | `services/chatbot-service`, pantallas FAQ y Consultas escaladas (hoy ocultas en `menu.ts`) | L |
| 8 | **Prórrogas en "Cumplimiento de fechas".** reports proyecta `plazo.prorrogado.v1` y compara con la fecha efectiva | Hoy el gráfico usa la fecha límite de la actividad. El avance y el semáforo sí respetan las prórrogas | `services/reports-service/app/domain.py` (`charts`), `projections.py` | S |
| 9 | **Notificaciones dentro de la app**, con una campana y contador de no leídas | Hoy todo aviso llega por correo | notifications-service (la tabla `Notificacion` ya existe), `frontend/src/shared/layout` | M |
| 10 | **Exportar la bitácora** a Excel o CSV con los mismos filtros | Para auditorías de la universidad | audit-service, `frontend/src/modules/audit/Bitacora.tsx` | S |
| 11 | **Coordinador edita los datos de su programa** (nombre, descripción), no solo su contenido | Hoy solo el admin puede editar un programa | academic (`PATCH /programas/{id}` con alcance), contrato | S |
| 12 | **Numeración propia por seguimiento** (por ejemplo `SEG-2026-000123-02`), además del número de caso | El enunciado pide "número de seguimiento"; hoy se usa el del caso | followup-service, evento `seguimiento.registrado.v1` (campo opcional) | S |
| 13 | **Tutor en el dashboard**, con la vista de sus postulantes | Las reglas lo permiten (alcance "sus postulantes"), pero el menú no lo muestra | `frontend/src/shared/layout/menu.ts` | S |
| 14 | **Recordatorios por WhatsApp** (Amazon End User Messaging o un proveedor externo) | Es el canal que más usan los postulantes | notifications-service (adaptador nuevo) | M |

## 3. Infraestructura para producción

La capa demo es desechable a propósito. Para que la universidad la use de verdad:

| # | Mejora | Por qué | Esfuerzo |
|---|---|---|---|
| 15 | **ECS Fargate** (o un ASG de EC2) detrás de un **ALB**, con un servicio por microservicio | Escala, reemplaza tareas caídas y despliega sin cortes | L |
| 16 | **RDS Multi-AZ** con respaldos automáticos, PITR y protección contra borrado | Disponibilidad y recuperación de datos | S |
| 17 | **Amazon MQ (RabbitMQ)** administrado, en lugar del contenedor | Sin perder colas si la instancia se reinicia | M |
| 18 | **Dominio propio + ACM**, HTTPS de punta a punta (CloudFront → ALB) y **AWS WAF** | Hoy el tramo CloudFront → EC2 va por HTTP con una cabecera secreta | M |
| 19 | **SES fuera de sandbox**, con dominio verificado, DKIM, SPF y DMARC | Hoy solo llegan correos a direcciones verificadas | S |
| 20 | **Observabilidad:** alarmas de CloudWatch (5xx, colas con mensajes viejos, CPU, espacio de RDS), panel y trazas con OpenTelemetry | Enterarse de un problema antes que los usuarios | M |
| 21 | **Entornos separados** (staging y producción) con su propio estado de Terraform; el bloqueo con `use_lockfile` ya existe | Probar cambios sin tocar lo que usan los postulantes | S |
| 22 | **Copias del bucket de evidencias:** versionado, ciclo de vida y replicación | Protección contra borrados accidentales | S |

## 4. Calidad y mantenimiento

| # | Mejora | Esfuerzo |
|---|---|---|
| 23 | **Prettier y ESLint obligatorios en la CI.** Hoy no se aplican y hay archivos con otro formato; requiere un commit de formato único | S |
| 24 | **reports con consultas filtradas** en vez de leer toda la proyección (índices por `kind` y por programa) | M |
| 25 | **Pruebas de carga** (k6) del dashboard y de la carga de evidencias | S |
| 26 | **Prueba que falla de vez en cuando en el frontend:** la suite completa falló una vez sin causa clara. Buscarla y estabilizarla | S |
| 27 | **Accesibilidad:** auditoría con axe en la CI (hoy se revisó a mano) | S |

## 5. Orden sugerido

1. Primero lo que protege lo que ya existe: 1, 3, 4, 5 y 23.
2. Después, automatizar: 2 y 6.
3. Luego el producto: 8, 7 y 9.
4. Por último, la infraestructura de producción, solo si la universidad decide usar SGM: 15 a 22.
