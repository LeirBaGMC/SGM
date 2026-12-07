#!/usr/bin/env bash
# Crea únicamente la capa temporal; Terraform conserva la confirmación interactiva.
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/tf.sh demo apply "$@"
printf '\nInfraestructura demo creada. URLs de destino para el despliegue:\n'
bash scripts/tf.sh demo output -raw frontend_url
printf '\n'
bash scripts/tf.sh demo output -raw api_url
printf '\n\nSiguiente paso: bash scripts/demo-images.sh y luego bash scripts/demo-deploy.sh\n'
