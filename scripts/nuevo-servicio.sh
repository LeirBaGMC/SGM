#!/usr/bin/env bash
# Crea un servicio nuevo a partir de la plantilla.
# Uso: bash scripts/nuevo-servicio.sh academic-service nest
#      bash scripts/nuevo-servicio.sh reports-service fastapi
set -euo pipefail
cd "$(dirname "$0")/.."
NOMBRE="${1:?Indica el nombre, por ejemplo academic-service}"
TIPO="${2:?Indica el tipo: nest o fastapi}"
[[ "$NOMBRE" =~ ^[a-z]+-service$ ]] || { echo "El nombre debe ser <algo>-service en minúsculas" >&2; exit 1; }
case "$TIPO" in nest) ORIGEN=templates/nestjs-service ;; fastapi) ORIGEN=templates/fastapi-service ;; *) echo "Tipo inválido" >&2; exit 1 ;; esac
DESTINO="services/$NOMBRE"
if [ -n "$(ls -A "$DESTINO" 2>/dev/null | grep -v '^.gitkeep$')" ]; then echo "$DESTINO ya tiene archivos" >&2; exit 1; fi
DB="${NOMBRE%-service}"
mkdir -p "$DESTINO" && rm -f "$DESTINO/.gitkeep"
cp -R "$ORIGEN"/. "$DESTINO"/
rm -f "$DESTINO/README.md"
grep -rl --exclude-dir=node_modules -e '__SERVICE__' -e '__DB__' "$DESTINO" | while read -r f; do
  sed -i.bak -e "s/__SERVICE__/$NOMBRE/g" -e "s/__DB__/$DB/g" "$f" && rm -f "$f.bak"
done
echo "Servicio creado en $DESTINO (base de datos: $DB)"
