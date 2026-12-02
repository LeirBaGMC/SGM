# Capa permanent

Recursos que **no se destruyen** entre demos: Cognito (User Pool, dominio, grupos, Google, Microsoft, cliente local, cuentas demo), identidades SES, repositorios ECR y presupuesto.

## Requisitos
- Docker Desktop abierto (o `aws` y `terraform` instalados).
- `aws configure` hecho con un usuario IAM de tu cuenta, región `us-east-1`.

## Pasos
1. Estado de Terraform (una sola vez): `bash scripts/aws-bootstrap.sh`
2. `cp infrastructure/terraform/permanent/terraform.tfvars.example infrastructure/terraform/permanent/terraform.tfvars` y completa correo, correos de SES y prefijo de dominio.
3. Primera ejecución: `bash scripts/tf.sh permanent apply` (escribe `yes`).
4. Abre los correos de verificación de SES.
5. Copia la salida `redirect_uri_para_google_y_microsoft` y registra la app en Google Cloud y en Microsoft Entra.
6. Completa `google_*`, `microsoft_*`, `demo_users` y `demo_password` en `terraform.tfvars` y ejecuta otra vez `bash scripts/tf.sh permanent apply`.
7. Ver los datos para el `.env`: `bash scripts/tf.sh permanent output`.

`terraform.tfvars` tiene secretos: está en `.gitignore`, nunca lo subas.
