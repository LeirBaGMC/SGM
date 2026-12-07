#!/usr/bin/env bash
# Carga los datos de la exposición: un programa con 6 postulantes en riesgo bajo, medio y alto, sus entregas,
# revisiones y seguimientos. Usa el código de cada servicio dentro de su contenedor (mismos datos y eventos que
# la aplicación) con un reloj simulado para que las fechas queden en el pasado. Se puede repetir.
# Requisitos: los servicios arriba y que las cuentas admin, coordinador y tutor hayan entrado una vez.
# Uso local:  bash scripts/demo-datos.sh
# En AWS:     SOLO=datos bash scripts/demo-deploy.sh   (envía este mismo script a la EC2)
set -euo pipefail
export MSYS_NO_PATHCONV=1
DIR="$(cd "$(dirname "$0")" && pwd)/demo-datos"
export DEMO_HOY="${DEMO_HOY:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"

contenedor() {
  local id
  id="$(docker ps -q --filter "label=com.docker.compose.service=$1" | head -1)"
  [ -n "$id" ] || { echo "No está corriendo $1." >&2; exit 1; }
  echo "$id"
}
fase() { # servicio, archivo, descripción
  echo "==> $3"
  cat "$DIR/comun.cjs" "$DIR/$2" | docker exec -i \
    -e DEMO_HOY -e DEMO_ADMIN_EMAIL -e DEMO_COORDINADOR_EMAIL -e DEMO_TUTOR_EMAIL \
    -w "/repo/services/$1" "$(contenedor "$1")" node -
}
fase academic-service academic.cjs "Programa, curso, postulantes e inscripciones"
fase evidence-service evidence.cjs "Entregas y revisiones (espera a que lleguen las inscripciones)"
fase followup-service followup.cjs "Casos y seguimientos (espera a que lleguen las entregas)"
echo
echo "Datos de demo listos. El semáforo y el dashboard se actualizan en segundos."
