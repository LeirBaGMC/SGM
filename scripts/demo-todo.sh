#!/usr/bin/env bash
# Despliegue completo con un solo comando y una sola confirmación ("yes" de Terraform):
#   1. Revisión previa (scripts/demo-revisar.sh). Si solo faltan imágenes, las construye y sube.
#   2. Infraestructura (scripts/demo-up.sh): ~8-10 min, lo que tarda RDS.
#   3. Servicios, frontend y prueba de humo (scripts/demo-deploy.sh): ~5-8 min.
# Al final quedan dos pasos manuales: entrar una vez con cada cuenta y cargar los datos.
# Uso: bash scripts/demo-todo.sh            (argumentos extra van a terraform apply)
set -euo pipefail
cd "$(dirname "$0")/.."
INICIO=$SECONDS
reloj() { printf '%dm%02ds' $(((SECONDS - INICIO) / 60)) $(((SECONDS - INICIO) % 60)); }
fase() { printf '\n######## %s   [%s]\n' "$*" "$(reloj)"; }

fase "1/3 Revisión previa"
REVISION="$(mktemp)"; trap 'rm -f -- "$REVISION"' EXIT
if ! bash scripts/demo-revisar.sh | tee "$REVISION"; then
  # La única falla que se corrige sola es la de imágenes; cualquier otra detiene el despliegue.
  if grep 'FALLA' "$REVISION" | grep -vq 'Faltan imágenes'; then
    echo "La revisión previa encontró fallas (arriba). No se creó nada." >&2
    exit 1
  fi
  fase "1b Construyendo y subiendo las imágenes que faltan"
  bash scripts/demo-images.sh
fi
if grep -q 'La demo YA está creada' "$REVISION"; then
  echo "La demo ya existe: solo se vuelve a desplegar sobre ella (Terraform no debería cambiar nada)."
fi

fase "2/3 Infraestructura (Terraform pedirá escribir yes)"
bash scripts/demo-up.sh "$@"

fase "3/3 Servicios, frontend y prueba de humo"
bash scripts/demo-deploy.sh

fase "Listo en $(reloj)"
cat <<'PASOS'
Falta (manual, ~3 min):
  1. Abre la URL de arriba y entra UNA vez con las cuentas admin, coordinador y tutor
     (el sistema registra cada cuenta en su primer ingreso).
  2. Carga los datos de la exposición:  SOLO=datos bash scripts/demo-deploy.sh
PASOS
