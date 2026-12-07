#!/usr/bin/env bash
# Construye las 7 APIs y NGINX para linux/amd64 y las sube a ECR (repositorios sgm/<nombre> de la capa permanente).
# La etiqueta es el commit corto: así se sabe exactamente qué código corre en AWS.
# Uso: bash scripts/demo-images.sh [servicio ...]     (sin argumentos: todas)
# Requiere Docker y las credenciales de "aws configure". No crea ni borra recursos.
set -euo pipefail
cd "$(dirname "$0")/.."

TODAS=(academic-service evidence-service followup-service notifications-service audit-service reports-service chatbot-service nginx)
if [ "$#" -gt 0 ]; then IMAGENES=("$@"); else IMAGENES=("${TODAS[@]}"); fi
for img in "${IMAGENES[@]}"; do
  [[ " ${TODAS[*]} " == *" $img "* ]] || { echo "No existe la imagen '$img'. Opciones: ${TODAS[*]}" >&2; exit 1; }
done

# Una etiqueta debe corresponder a un commit: no se publica código sin confirmar.
if [ -n "$(git status --porcelain -- services packages infrastructure/nginx package.json package-lock.json)" ] && [ "${PERMITIR_CAMBIOS:-}" != "1" ]; then
  echo "Hay cambios sin commit en services/, packages/ o infrastructure/nginx. Haz commit primero" >&2
  echo "(o usa PERMITIR_CAMBIOS=1 solo para una prueba)." >&2
  exit 1
fi
# Etiqueta = último commit que cambió el código de las imágenes (un commit solo de scripts no obliga a reconstruir).
TAG="${IMAGE_TAG:-$(git log -1 --format=%h --abbrev=12 -- services packages infrastructure/nginx package.json package-lock.json)}"

REGION="${AWS_REGION:-us-east-1}"
CUENTA="$(bash scripts/aws.sh sts get-caller-identity --query Account --output text | tr -d '\r')"
REGISTRO="${CUENTA}.dkr.ecr.${REGION}.amazonaws.com"

bash scripts/aws.sh ecr get-login-password --region "$REGION" | tr -d '\r' | docker login --username AWS --password-stdin "$REGISTRO" >/dev/null
echo "Sesión iniciada en ${REGISTRO}. Etiqueta: ${TAG}"

for img in "${IMAGENES[@]}"; do
  destino="${REGISTRO}/sgm/${img}:${TAG}"
  echo
  echo "==> ${img}"
  if [ "$img" = nginx ]; then
    docker build --platform linux/amd64 -t "$destino" infrastructure/nginx
  else
    docker build --platform linux/amd64 -f "services/${img}/Dockerfile" -t "$destino" .
  fi
  docker push "$destino"
done

echo
echo "Imágenes publicadas con la etiqueta ${TAG}."
echo "Siguiente paso: bash scripts/demo-deploy.sh   (usa la misma etiqueta: IMAGE_TAG=${TAG})"
