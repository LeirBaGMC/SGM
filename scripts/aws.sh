#!/usr/bin/env bash
# Ejecuta la AWS CLI. Usa la instalada; si no existe, la corre en Docker.
# Credenciales: las de "aws configure" (carpeta ~/.aws) y AWS_PROFILE si lo defines.
set -euo pipefail
source "$(dirname "$0")/_docker-ruta.sh"
if command -v aws >/dev/null 2>&1; then exec aws "$@"; fi
exec docker run --rm -i \
  -v "$(ruta_docker "$HOME/.aws")":/root/.aws:ro \
  -e AWS_PROFILE -e AWS_REGION="${AWS_REGION:-us-east-1}" \
  amazon/aws-cli:2.22.35 "$@"
