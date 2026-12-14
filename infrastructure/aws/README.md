# Despliegue de SGM en AWS (capa demo)

Todo se hace desde tu máquina con la AWS CLI (credenciales de `aws configure`) y Docker, en Git Bash.
Terraform corre en Docker si no está instalado. Ningún secreto pasa por la línea de comandos ni por SSM:
la EC2 los lee de Secrets Manager con su rol.

```
demo-up.sh  →  demo-images.sh  →  demo-deploy.sh  →  (exposición)  →  demo-down.sh
Terraform      Docker + ECR       SSM + S3 + CloudFront                Terraform
```

## Ruta rápida (día de la exposición)

```sh
bash scripts/demo-revisar.sh     # la víspera y el mismo día: solo lee, avisa de lo que falta
bash scripts/demo-images.sh      # la víspera: deja las imágenes listas en ECR (lo más lento)
bash scripts/demo-todo.sh        # revisión + demo-up + demo-deploy, una sola confirmación ("yes")
SOLO=datos bash scripts/demo-deploy.sh   # después de entrar una vez con admin, coordinador y tutor
```

Con las imágenes ya en ECR, `demo-todo.sh` tarda unos 15 minutos: Terraform ya no espera la
propagación de CloudFront (la espera `demo-deploy.sh` antes de la prueba de humo, mientras arrancan los
servicios), el frontend se compila en paralelo con el arranque en la EC2 y cada paso imprime su tiempo.
Guía completa del día: [docs/despliegue/dia-de-la-exposicion.md](../../docs/despliegue/dia-de-la-exposicion.md).

## Pasos

| # | Comando | Qué hace | Tiempo |
|---|---|---|---|
| 0 | `cp infrastructure/terraform/demo/terraform.tfvars.example infrastructure/terraform/demo/terraform.tfvars` | Solo la primera vez | — |
| 1 | `bash scripts/demo-up.sh` | Crea red, EC2, RDS, buckets, CloudFront, SQS, secretos y el cliente Cognito de la demo. **Desde aquí se cobra.** Pide confirmación (`yes`). | 8-10 min (RDS; CloudFront termina en segundo plano) |
| 2 | `bash scripts/demo-images.sh` | Construye las 7 APIs y NGINX y las sube a ECR con el commit como etiqueta. Exige no tener cambios sin commit. | 10-15 min la primera vez |
| 3 | `bash scripts/demo-deploy.sh` | Comprueba las imágenes; por SSM crea las bases, arranca RabbitMQ y luego los servicios, verifica las colas y carga la semilla; compila y publica el frontend; prueba de humo. | 5-10 min |
| 4 | Abrir la URL que imprime el paso 3 e iniciar sesión | Prueba manual de login con Cognito | — |
| 4b | `SOLO=datos bash scripts/demo-deploy.sh` | Carga los datos de la exposición (6 postulantes en riesgo bajo, medio y alto, entregas, revisiones y seguimientos). Antes deben entrar una vez las cuentas admin, coordinador y tutor. Se puede repetir. | 2-4 min |
| 5 | `bash scripts/demo-down.sh` | Destruye la capa demo y verifica que no quede nada cobrando | 10-15 min |

Los pasos 2 y 3 se pueden repetir para publicar una versión nueva (mismos recursos, sin costo extra).
Partes sueltas del paso 3: `SOLO=api`, `SOLO=frontend` o `SOLO=humo bash scripts/demo-deploy.sh`.

### Datos de la exposición

`scripts/demo-datos.sh` (local) o `SOLO=datos` (AWS) crea el programa "Maestría en Ingeniería de Software" con un curso
de 4 actividades y 6 postulantes asignados al tutor demo. Usa el código de cada servicio dentro de su contenedor, así que
los datos y los eventos son los reales; solo el reloj se mueve para que las fechas queden en el pasado. Al final recalcula
el semáforo con la fecha real e imprime el riesgo de cada postulante. Los postulantes no tienen cuenta en Cognito
(correos `@example.com`): solo sirven para mostrar datos. Variables opcionales: `DEMO_ADMIN_EMAIL`,
`DEMO_COORDINADOR_EMAIL`, `DEMO_TUTOR_EMAIL` (por defecto, el primer usuario activo con cada rol).

| Postulante | Avance | Riesgo | Para mostrar |
|---|---|---|---|
| Valeria Andrade | 75 % | Bajo | Va adelantada |
| Martín Cedeño | 50 % | Medio | Una evidencia esperando revisión en la bandeja del tutor |
| Lucía Paredes | 50 % | Medio | Ensayo rechazado y vuelto a subir; caso con seguimiento respondido |
| Andrés Vera | 25 % | Alto | Inactividad y caso con 2 seguimientos sin respuesta |
| Camila Ruiz | 0 % | Alto | Pasó la mitad del plazo sin entregas |
| Diego Salazar | 100 % | Bajo | Curso completado |

## Qué hay en la EC2

- `/opt/sgm/docker-compose.yml` (copia de [docker-compose.aws.yml](docker-compose.aws.yml)).
- `/opt/sgm/deploy.env`: valores no secretos (registro ECR, etiqueta, host RDS, bucket, cola, Cognito, remitente).
- `/opt/sgm/runtime.env`: secretos, solo root. Lo regenera `sgm-refresh-secrets`.
- RabbitMQ va en un contenedor con volumen; PostgreSQL es RDS (una base y un usuario por servicio, con SSL).
- Logs de cada contenedor en CloudWatch, grupo `/sgm/sgm-demo`, 7 días.

## Por qué el arranque es ordenado

Un evento publicado antes de que exista la cola de un consumidor se pierde para ese consumidor
(pasó en local con `programa.coordinadores.actualizados.v1` y reports). Por eso `demo-remoto.sh`
arranca RabbitMQ, luego todas las APIs, espera a que existan las colas de evidence, followup,
notifications y reports, y solo entonces carga la semilla. Cuando audit o chatbot consuman eventos,
agrega su cola a `COLAS` en [scripts/demo-remoto.sh](../../scripts/demo-remoto.sh).

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| `demo-deploy.sh` dice "Falta sgm/…:etiqueta" | Corre `demo-images.sh` con el mismo commit, o define `IMAGE_TAG`. |
| El comando SSM termina en `Failed` | El script imprime la salida y los errores. Detalle por contenedor en CloudWatch → `/sgm/sgm-demo`. |
| Un servicio no queda `healthy` | Casi siempre migraciones o conexión a RDS: revisa su log en CloudWatch. |
| La prueba de humo da 403 | CloudFront no envía la cabecera de origen correcta: vuelve a aplicar `demo-up.sh` (la IP de la EC2 cambia al detenerla). |
| La prueba de humo da 502/504 | NGINX arriba pero el servicio no: `SOLO=api` de nuevo y revisa logs. |
| El login vuelve con error de Cognito | El frontend debe usar el cliente de la demo: `SOLO=frontend` de nuevo. |
| No llegan correos | SES está en sandbox: solo entrega a identidades verificadas. Remitente: `MAIL_FROM` (por defecto la primera identidad SES). |
| Se ve la versión vieja del frontend | La invalidación de CloudFront tarda 1-2 min. |

## Costo aproximado

EC2 t3.medium + RDS db.t4g.micro + IP pública ≈ 0,07 USD/hora (≈ 1,7 USD/día). Presupuesto `sgm-mensual`: 10 USD.
Destruye la capa demo cuando no se use.

## Probado y no probado

- Probado en local: sintaxis y shellcheck de los scripts; `docker compose config` del compose de AWS;
  el SQL de bases contra PostgreSQL 16 con un maestro **no** superusuario (como RDS), dos veces seguidas;
  NGINX con la cabecera de origen; el armado y desempaquetado del comando SSM; `terraform fmt/validate/test`.
- Probado en AWS real el 2026-12-07 (pasos 1-5 y destrucción): login Cognito por CloudFront; APIs de admin;
  consentimiento, perfil, postulación, asignación e inscripción; evidencia subida a S3 y descargada con URL
  prefirmada; bandeja del tutor y rechazo; correos SES de inscripción y evidencia rechazada enviados;
  dashboard y PDF de reportes; sin errores en CloudWatch. `demo-down.sh` destruyó los 52 recursos.

## SES en modo sandbox

- Solo entrega a identidades verificadas, y `nombre+rol@gmail.com` es otra identidad distinta de `nombre@gmail.com`.
  Las cuentas demo `+rol` están en `ses_emails` de la capa permanente; cada una debe abrir su enlace de verificación.
- El remitente también debe estar verificado: `demo-deploy.sh` elige la primera identidad con estado `Success`.
- La asignación de un postulante no lo inscribe: el postulante confirma con "Inscribirme" y ahí sale el correo.

## Asistente de SGM en n8n

Importa `n8n-sgm.json` en n8n, asigna una credencial Header Auth exclusiva con el encabezado
`X-SGM-Token` y publica el flujo. Las reglas de n8n seleccionan herramientas permitidas. SGM
ejecuta cada acción con los permisos del usuario y confirma las que modifican datos.

Guarda la URL HTTPS del webhook y su token hexadecimal de 64 caracteres como
`N8N_WEBHOOK_URL` y `N8N_WEBHOOK_TOKEN` en un secreto de Secrets Manager. Concede únicamente la
lectura de ese secreto al rol de la EC2 de SGM. En la instancia, ejecuta
`configurar-chatbot-n8n.sh <región> <identificador-del-secreto>` por SSM para preparar el entorno
del chatbot. Luego recrea solo `chatbot-service` con Docker Compose.

El archivo que lee Compose persiste en la instancia entre publicaciones de la aplicación. Si se
reemplaza la EC2, vuelve a autorizar su rol y ejecuta el script en la nueva instancia. Sin esa
configuración, SGM procesa las consultas con las reglas y FAQ locales.
