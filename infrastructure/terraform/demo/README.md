# Capa demo temporal

Terraform separado de `permanent`: lee sus outputs desde el mismo bucket
`sgm-tfstate-<cuenta>`, key `permanent/terraform.tfstate`. Su propio estado usa
`demo/terraform.tfstate`. Nunca aplica ni destruye la capa permanente.

## Recursos

- VPC sin NAT: EC2 Amazon Linux 2023 x86_64 en subred pública y PostgreSQL 16
  `db.t4g.micro` cifrado en dos subredes privadas. RDS solo acepta 5432 desde EC2.
- Grupo dedicado para la prefix list de CloudFront, únicamente puerto 80. Sin SSH.
- Docker y Compose con versión fija y checksum, SSM, IMDSv2 y disco cifrado.
- Buckets privados de frontend y evidencias, con cifrado y `force_destroy`.
- CloudFront con OAC a S3, Function para rutas SPA y `/api/*` a EC2. API sin
  caché, con Authorization reenviado, HTTPS del cliente y cabecera secreta de origen.
  No se convierten globalmente errores 403/404 de API en respuestas HTML.
- Cliente Cognito de demo con callback `/auth/callback` en CloudFront.
- SQS `daily-review`, DLQ y Scheduler diario a las 08:00 America/Guayaquil.
- Secretos de runtime, secreto maestro gestionado por RDS y logs de siete días.

## Uso (ejecución manual)

```sh
cp infrastructure/terraform/demo/terraform.tfvars.example infrastructure/terraform/demo/terraform.tfvars
bash scripts/tf.sh demo plan
bash scripts/demo-up.sh
# Cuando termine la exposición:
bash scripts/demo-down.sh
```

Se conservan las confirmaciones normales de Terraform. `demo-down.sh` captura
los identificadores antes de destruir, comprueba que no quedan instancias,
snapshots, backups RDS retenidos ni EIP de esa demo y falla si no puede verificarlo.
No elimina recursos extra por su cuenta. Si hubo un apply parcial sin outputs,
usa `scripts/tf.sh demo destroy` y revisa manualmente los recursos etiquetados.

Los buckets y los datos temporales se eliminan con `destroy`; no se crea snapshot
final de RDS. No reutilices este entorno para datos que deban conservarse.

## Integración del despliegue

Implementado en `scripts/demo-images.sh`, `scripts/demo-deploy.sh` y `scripts/demo-remoto.sh`.
Guía paso a paso: [infrastructure/aws/README.md](../../aws/README.md).

El apply prepara infraestructura; no publica frontend ni despliega los servicios.
El pipeline SSM debe:

1. Esperar `cloud-init status --wait` y comprobar `docker compose version`.
2. Aprovisionar las siete bases y usuarios separados con el secreto maestro RDS,
   usando nombres y permisos propios por servicio. No ejecutar las APIs como master.
3. Publicar el frontend en el bucket y configurar Cognito con los outputs.
4. Aportar el Compose de AWS con imágenes ECR y adaptadores S3/SES/Bedrock/SQS.
5. Cargar `/opt/sgm/runtime.env`: NGINX recibe `ORIGIN_VERIFY_SECRET` y las APIs
   `INTERNAL_TOKEN`. El archivo solo lo puede leer root. No incluirlo en logs.
6. Configurar el driver awslogs con el grupo indicado en `/opt/sgm/deployment.env`.
7. Arrancar por SSM y probar la URL de CloudFront. Solo NGINX publica el puerto 80.

`sgm-refresh-secrets` permite regenerar runtime.env después de rotar los secretos;
reinicia los contenedores afectados. User data solo contiene el ARN del secreto.
La instancia usa IP pública dinámica: tras detener/arrancar EC2 se debe volver a
aplicar Terraform para actualizar el origen de CloudFront antes de la demo.

La revisión SQS lleva `{tipo: "revision.diaria", scheduledTime: ...}`. El adaptador
de notifications-service debe convertir scheduledTime a la fecha de Guayaquil
y publicar el evento del catálogo con su mecanismo de deduplicación.

## Permisos y validación

El rol EC2 lee solo los repositorios ECR del proyecto, accede al bucket de
evidencias, identidades SES permanentes, modelos Bedrock enumerados, la cola
daily-review, secretos de demo, grupo de logs y pool Cognito. SSM usa la política
administrada básica. ECR GetAuthorizationToken requiere Resource `*`.
Los permisos Cognito incluyen las operaciones que necesita academic-service.
Los modelos Bedrock regionales deben estar disponibles en la cuenta; no se
habilitan modelos ni perfiles entre regiones automáticamente.

```sh
terraform -chdir=infrastructure/terraform/demo fmt -check -recursive
terraform -chdir=infrastructure/terraform/demo init -backend=false -input=false
terraform -chdir=infrastructure/terraform/demo validate
terraform -chdir=infrastructure/terraform/demo test
bash -n scripts/demo-up.sh scripts/demo-down.sh
bash infrastructure/terraform/demo/tests/scripts.test.sh
```

El test de Terraform usa proveedores simulados y siete aserciones del plan.
Los tests Bash usan dobles locales y no ejecutan apply/destroy reales.
Estas comprobaciones no requieren estado ni credenciales AWS. `validate` no
comprueba cuotas, modelos, identidades, disponibilidad de RDS o permisos reales.
Esta entrega no ejecuta `apply` ni `destroy` y no afirma un despliegue verificado.

Referencias: [CloudFront en Terraform](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/cloudfront_distribution),
[horarios y zonas de Scheduler](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html),
[instalación manual de Compose](https://docs.docker.com/compose/install/linux/).
