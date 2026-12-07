#!/usr/bin/env bash
# Se ejecuta EN LA EC2, como root, enviado por scripts/demo-deploy.sh con SSM. No lo corras en tu máquina.
# demo-deploy.sh antepone las variables: COMPOSE_TXT, DEPLOY_ENV_TXT, RDS_SECRET_ARN, ECR_REGISTRY, AWS_REGION, DB_HOST.
# Ningún secreto pasa por SSM: las contraseñas se leen aquí de Secrets Manager con el rol de la EC2.
set -euo pipefail
export AWS_DEFAULT_REGION="$AWS_REGION"
paso() { printf '\n==> %s\n' "$*"; }

paso "Esperando a que termine la preparación de la EC2"
cloud-init status --wait >/dev/null || { cloud-init status --long; exit 1; }
docker compose version

paso "Archivos de despliegue en /opt/sgm"
install -d -m 0700 /opt/sgm
cd /opt/sgm
umask 077
printf '%s\n' "$COMPOSE_TXT" > docker-compose.yml
printf '%s\n' "$DEPLOY_ENV_TXT" > deploy.env
/usr/local/sbin/sgm-refresh-secrets
for clave in ORIGIN_VERIFY_SECRET INTERNAL_TOKEN DB_SERVICES_PASSWORD RABBITMQ_PASSWORD; do
  grep -q "^${clave}=." runtime.env || { echo "runtime.env no tiene ${clave}" >&2; exit 1; }
done
C=(docker compose --env-file deploy.env --env-file runtime.env -f docker-compose.yml)
"${C[@]}" config --quiet

paso "Bases de datos: una base y un usuario por servicio (idempotente)"
MAESTRO="$(aws secretsmanager get-secret-value --secret-id "$RDS_SECRET_ARN" --query SecretString --output text)"
PGUSER="$(printf '%s' "$MAESTRO" | python3 -c 'import json,sys; print(json.load(sys.stdin)["username"])')"
PGPASSWORD="$(printf '%s' "$MAESTRO" | python3 -c 'import json,sys; print(json.load(sys.stdin)["password"])')"
DB_SERVICES_PASSWORD="$(grep '^DB_SERVICES_PASSWORD=' runtime.env | cut -d= -f2-)"
unset MAESTRO
export PGUSER PGPASSWORD DB_SERVICES_PASSWORD
psql_rds() {
  docker run --rm -i -e PGUSER -e PGPASSWORD -e DB_SERVICES_PASSWORD -e PGSSLMODE=require \
    postgres:16-alpine psql -q -h "$DB_HOST" -v ON_ERROR_STOP=1 "$@"
}
for db in academic evidence followup notifications audit reports chatbot; do
  # \getenv evita poner la contraseña en la línea de comandos. En RDS el usuario maestro no es
  # superusuario: en PostgreSQL 16 necesita el permiso SET sobre el rol para crear la base con ese dueño.
  psql_rds -d sgm <<SQL
\getenv pw DB_SERVICES_PASSWORD
SELECT format('CREATE ROLE %I LOGIN', '${db}') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${db}') \gexec
SELECT format('ALTER ROLE %I PASSWORD %L', '${db}', :'pw') \gexec
SELECT format('GRANT %I TO CURRENT_USER WITH SET TRUE', '${db}') WHERE NOT pg_has_role(CURRENT_USER, '${db}', 'SET') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', '${db}', '${db}') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${db}') \gexec
REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
SQL
  echo "  ${db}: lista"
done
# El chatbot guarda vectores (pgvector); la extensión la crea el usuario maestro.
psql_rds -d chatbot -c 'CREATE EXTENSION IF NOT EXISTS vector;'
unset PGPASSWORD DB_SERVICES_PASSWORD

paso "Descargando imágenes de ECR"
aws ecr get-login-password | docker login --username AWS --password-stdin "$ECR_REGISTRY" >/dev/null
"${C[@]}" pull --quiet

paso "Arrancando RabbitMQ y luego los servicios (aplican sus migraciones al arrancar)"
"${C[@]}" up -d --wait --wait-timeout 180 rabbitmq
"${C[@]}" up -d --wait --wait-timeout 420 --remove-orphans

paso "Comprobando que cada consumidor declaró su cola antes de cargar datos"
# Un evento publicado antes de que exista la cola de un consumidor se pierde para ese consumidor.
COLAS=(evidence-service.academic followup-service.academico notifications-service.proyecciones reports-service.proyecciones audit-service.bitacora)
for intento in $(seq 1 24); do
  existentes="$("${C[@]}" exec -T rabbitmq rabbitmqctl list_queues -q name)"
  faltan=()
  for cola in "${COLAS[@]}"; do grep -qx "$cola" <<<"$existentes" || faltan+=("$cola"); done
  [ "${#faltan[@]}" -eq 0 ] && break
  [ "$intento" -eq 24 ] && { echo "Faltan colas: ${faltan[*]}" >&2; exit 1; }
  sleep 5
done
echo "  ${#COLAS[@]} colas listas"

paso "Semilla de academic (parámetros y catálogo demo; idempotente)"
"${C[@]}" exec -T academic-service node prisma/seed.cjs

paso "Estado final"
"${C[@]}" ps --format 'table {{.Service}}\t{{.Status}}'
docker image prune -f >/dev/null
