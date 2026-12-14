# Publicación de SGM desde GitHub Actions

Con el Bloque 2 levantado, abre **Actions → Desplegar SGM en AWS → Run workflow** y elige `main`. El job publica las ocho imágenes en ECR con el SHA del commit, actualiza la aplicación por SSM, publica el frontend en S3 y verifica CloudFront. Los despliegues se ejecutan de uno en uno.

GitHub usa OIDC y el rol indicado en `SGM_AWS_DEPLOY_ROLE_ARN`. La variable `SGM_AWS_DEPLOY_CONFIG` contiene una selección de outputs de Terraform. El runner recibe identificadores y endpoints, sin acceso al estado remoto ni a los valores de los secretos. El ARN del secreto de base de datos solo identifica el secreto que la instancia ya tiene permiso de leer.

Después de recrear el Bloque 2, actualiza los outputs explícitamente desde una sesión autorizada y ajusta la política del rol a los nuevos recursos.

```bash
bash scripts/tf.sh demo output -json |
  jq 'with_entries(select(.key | IN(
    "cleanup_region", "instance_id", "frontend_url", "ecr_registry",
    "cognito_user_pool_id", "cognito_client_id", "cognito_domain_url",
    "rds_endpoint", "evidencias_bucket", "daily_review_queue_url",
    "log_group", "rds_secret_arn", "frontend_bucket", "cloudfront_distribution_id"
  ))) | map_values({value})' |
  gh variable set SGM_AWS_DEPLOY_CONFIG
```

La rama de incorporación `codex/deploy-aws` solo se usa para la primera publicación. Retira su permiso OIDC después de la prueba.
