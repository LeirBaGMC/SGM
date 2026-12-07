#!/usr/bin/env bash
# Ejecuta Terraform sobre una capa: permanent o demo.
# Uso: bash scripts/tf.sh permanent plan|apply|output|destroy
# Usa terraform instalado; si no existe, lo corre en Docker.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/_docker-ruta.sh
CAPA="${1:?Indica la capa: permanent o demo}"; shift
ACCION="${1:?Indica la acción: plan, apply, output o destroy}"; shift
DIR="infrastructure/terraform/${CAPA}"
[ -d "$DIR" ] || { echo "No existe ${DIR}" >&2; exit 1; }
[ -f "$DIR/terraform.tfvars" ] || [ "$ACCION" = "output" ] || { echo "Falta ${DIR}/terraform.tfvars (copia terraform.tfvars.example)" >&2; exit 1; }

CUENTA="$(bash scripts/aws.sh sts get-caller-identity --query Account --output text | tr -d '\r')"
BUCKET="sgm-tfstate-${CUENTA}"

tf() {
  if command -v terraform >/dev/null 2>&1; then
    (cd "$DIR" && terraform "$@")
  else
    docker run --rm -i \
      -v "$(ruta_docker "$PWD")":/work -w "/work/${DIR}" \
      -v "$(ruta_docker "$HOME/.aws")":/root/.aws:ro \
      -e AWS_PROFILE -e AWS_REGION="${AWS_REGION:-us-east-1}" \
      hashicorp/terraform:1.10.5 "$@"
  fi
}

# init solo cuando hace falta (primera vez, otro bucket o lock file cambiado): ahorra 10-20 s por llamada.
# TF_INIT=1 lo fuerza.
estado_init="$DIR/.terraform/terraform.tfstate"
if [ "${TF_INIT:-}" = 1 ] || ! grep -q "\"${BUCKET}\"" "$estado_init" 2>/dev/null || [ "$DIR/.terraform.lock.hcl" -nt "$estado_init" ]; then
  tf init -input=false -reconfigure -backend-config="bucket=${BUCKET}" >/dev/null
fi
tf "$ACCION" "$@"
