#!/usr/bin/env bash
# Despliega SGM sobre la capa demo ya creada (bash scripts/demo-up.sh) con imágenes ya publicadas
# (bash scripts/demo-images.sh). Se puede repetir: cada paso es idempotente.
#   1. Comprueba que las imágenes de la etiqueta existen en ECR.
#   2. Por SSM: bases en RDS, compose, arranque ordenado y semilla (scripts/demo-remoto.sh).
#   3. Compila el frontend con el cliente Cognito de la demo, lo sube a S3 e invalida CloudFront.
#   4. Prueba de humo a través de CloudFront.
# Uso: bash scripts/demo-deploy.sh            (o SOLO=api | SOLO=frontend | SOLO=humo | SOLO=datos)
#   SOLO=datos carga los datos de la exposición (scripts/demo-datos.sh) en la EC2; no va incluido en "todo".
# Variables opcionales: IMAGE_TAG (por defecto el commit actual), MAIL_FROM (por defecto la primera identidad SES).
set -euo pipefail
cd "$(dirname "$0")/.."
AWS() { bash scripts/aws.sh "$@" | tr -d '\r'; }
INICIO=$SECONDS
reloj() { printf '%dm%02ds' $(((SECONDS - INICIO) / 60)) $(((SECONDS - INICIO) % 60)); }
paso() { printf '\n==> %s   [%s]\n' "$*" "$(reloj)"; }
SOLO="${SOLO:-todo}"
case "$SOLO" in todo|api|frontend|humo|datos) ;; *) echo "SOLO debe ser api, frontend, humo o datos" >&2; exit 1 ;; esac

if [ -n "${SGM_DEPLOY_OUTPUTS_FILE:-}" ]; then
  paso "Leyendo la configuración de publicación"
  SALIDAS="$(cat "$SGM_DEPLOY_OUTPUTS_FILE")"
else
  paso "Leyendo los outputs de Terraform (capa demo)"
  SALIDAS="$(bash scripts/tf.sh demo output -json | tr -d '\r')"
fi
salida() { printf '%s' "$SALIDAS" | python -c 'import json,sys; print(json.load(sys.stdin)[sys.argv[1]]["value"])' "$1"; }
REGION="$(salida cleanup_region)"
INSTANCIA="$(salida instance_id)"
URL="$(salida frontend_url)"
REGISTRO="$(salida ecr_registry)"
export AWS_REGION="$REGION"
echo "Instancia ${INSTANCIA} · ${URL}"

TMP="$(mktemp -d)"
COMPILANDO=""
# Si algo falla, no deja una compilación del frontend corriendo en segundo plano.
trap '[ -z "$COMPILANDO" ] || kill "$COMPILANDO" 2>/dev/null; rm -rf -- "$TMP"' EXIT

# Ejecuta un script bash en la EC2 por SSM y espera el resultado.
ejecutar_ssm() { # archivo, comentario, aviso
  python - "$1" "$TMP/parametros.json" <<'PY'
import base64, gzip, json, sys
script = open(sys.argv[1], "rb").read()
# Un solo comando corto: el script va comprimido (SSM limita el tamaño de los parámetros).
carga = base64.b64encode(gzip.compress(script, 9)).decode()
cmd = ("umask 077; printf '%s' '" + carga + "' | base64 -d | gunzip > /tmp/sgm-deploy.sh"
       " && bash /tmp/sgm-deploy.sh; s=$?; rm -f /tmp/sgm-deploy.sh; exit $s")
print(f"Comando SSM: {len(cmd)} bytes", file=sys.stderr)
json.dump({"commands": [cmd], "executionTimeout": ["1800"]}, open(sys.argv[2], "w"))
PY
  local ruta="$TMP/parametros.json" comando estado
  command -v cygpath >/dev/null 2>&1 && ruta="$(cygpath -m "$ruta")"
  comando="$(AWS ssm send-command --region "$REGION" --instance-ids "$INSTANCIA" \
    --document-name AWS-RunShellScript --comment "$2" \
    --parameters "file://${ruta}" --query Command.CommandId --output text)"
  echo "Comando SSM ${comando}. $3"
  while :; do
    sleep 5
    estado="$(AWS ssm get-command-invocation --region "$REGION" --command-id "$comando" --instance-id "$INSTANCIA" --query Status --output text 2>/dev/null || echo Pending)"
    case "$estado" in Pending|InProgress|Delayed) printf '.' ;; *) break ;; esac
  done
  echo
  AWS ssm get-command-invocation --region "$REGION" --command-id "$comando" --instance-id "$INSTANCIA" --query StandardOutputContent --output text
  if [ "$estado" != Success ]; then
    echo "--- Errores ---" >&2
    AWS ssm get-command-invocation --region "$REGION" --command-id "$comando" --instance-id "$INSTANCIA" --query StandardErrorContent --output text >&2
    echo "El comando terminó en estado ${estado}. Revisa los logs en CloudWatch (/sgm/...)." >&2
    exit 1
  fi
}

if [ "$SOLO" = datos ]; then
  paso "Cargando los datos de la exposición en la EC2"
  # Un comando SSM por archivo (cada uno queda en ~3 KB) y al final uno que ejecuta.
  DESTINO=/opt/sgm/demo-datos
  for f in scripts/demo-datos.sh scripts/demo-datos/*.cjs; do
    {
      echo "set -euo pipefail; mkdir -p $DESTINO/scripts/demo-datos"
      printf "cat > %s/%s <<'FIN_SGM_DATOS'\n" "$DESTINO" "$f"
      tr -d '\r' < "$f"
      printf 'FIN_SGM_DATOS\n'
    } > "$TMP/archivo.sh"
    ejecutar_ssm "$TMP/archivo.sh" "SGM datos: $(basename "$f")" "Copiando $(basename "$f")."
  done
  printf 'cd %s && bash scripts/demo-datos.sh\n' "$DESTINO" > "$TMP/datos.sh"
  ejecutar_ssm "$TMP/datos.sh" "SGM datos de demo" "Tarda 1-3 minutos."
  echo "Listo. Abre ${URL} y entra como tutor o coordinador."
  exit 0
fi

compilar_frontend() {
  local pool
  pool="$(salida cognito_user_pool_id)"
  (
    cd frontend
    [ -d node_modules ] || npm ci
    VITE_COGNITO_AUTHORITY="https://cognito-idp.${REGION}.amazonaws.com/${pool}" \
    VITE_COGNITO_CLIENT_ID="$(salida cognito_client_id)" \
    VITE_COGNITO_DOMAIN="$(salida cognito_domain_url)" \
      npm run build
  )
}

# En "todo" el frontend se compila en segundo plano mientras la EC2 arranca los servicios.
if [ "$SOLO" = todo ]; then
  paso "Compilando el frontend en segundo plano para ${URL}"
  compilar_frontend > "$TMP/frontend.log" 2>&1 &
  COMPILANDO=$!
fi

if [ "$SOLO" = todo ] || [ "$SOLO" = api ]; then
  # Etiqueta = último commit que cambió el código de las imágenes (un commit solo de scripts no obliga a reconstruir).
  TAG="${IMAGE_TAG:-$(git log -1 --format=%h --abbrev=12 -- services packages infrastructure/nginx package.json package-lock.json)}"
  paso "Comprobando las imágenes ${TAG} en ECR"
  for img in academic-service evidence-service followup-service notifications-service audit-service reports-service chatbot-service nginx; do
    AWS ecr describe-images --region "$REGION" --repository-name "sgm/${img}" --image-ids "imageTag=${TAG}" --query 'imageDetails[0].imageTags[0]' --output text >/dev/null 2>&1 ||
      { echo "Falta sgm/${img}:${TAG}. Corre primero: bash scripts/demo-images.sh" >&2; exit 1; }
  done
  echo "Las 8 imágenes existen."

  # SES rechaza un remitente que no terminó su verificación: se elige el primero verificado.
  if [ -z "${MAIL_FROM:-}" ]; then
    IDENTIDADES="$(AWS ses list-identities --region "$REGION" --identity-type EmailAddress --query Identities --output text)"
    MAIL_FROM="$(AWS ses get-identity-verification-attributes --region "$REGION" --identities $IDENTIDADES --output json |
      python -c 'import json,sys; v=json.load(sys.stdin)["VerificationAttributes"]; print(next((k for k in sorted(v) if v[k]["VerificationStatus"]=="Success"), ""))')"
  fi
  [ -n "$MAIL_FROM" ] || { echo "No hay identidades SES verificadas; define MAIL_FROM" >&2; exit 1; }
  echo "Remitente de correos: ${MAIL_FROM}"

  # Valores no secretos que necesita el compose en la EC2.
  DEPLOY_ENV="$(cat <<ENV
ECR_REGISTRY=${REGISTRO}
IMAGE_TAG=${TAG}
DB_HOST=$(salida rds_endpoint)
S3_BUCKET=$(salida evidencias_bucket)
SQS_DAILY_REVIEW_URL=$(salida daily_review_queue_url)
COGNITO_USER_POOL_ID=$(salida cognito_user_pool_id)
COGNITO_CLIENT_IDS=$(salida cognito_client_id)
MAIL_FROM=${MAIL_FROM}
AWS_REGION=${REGION}
AWSLOGS_GROUP=$(salida log_group)
ENV
)"

  paso "Enviando el despliegue a la EC2 por SSM"
  {
    printf 'export COMPOSE_TXT=%q\n' "$(tr -d '\r' < infrastructure/aws/docker-compose.aws.yml)"
    printf 'export DEPLOY_ENV_TXT=%q\n' "$DEPLOY_ENV"
    printf 'export RDS_SECRET_ARN=%q ECR_REGISTRY=%q AWS_REGION=%q DB_HOST=%q\n' \
      "$(salida rds_secret_arn)" "$REGISTRO" "$REGION" "$(salida rds_endpoint)"
    tr -d '\r' < scripts/demo-remoto.sh
  } > "$TMP/remoto.sh"
  ejecutar_ssm "$TMP/remoto.sh" "SGM ${TAG}" "Puede tardar 5-10 minutos la primera vez."
fi

# Los manifiestos incluyen módulos de carga diferida que index.html no referencia directamente.
publicar_frontend() {
  local bucket="$1" actual anterior publicado previo existe
  local prefijo="s3://$bucket/.sgm-deploy"
  (cd frontend/dist && find assets -type f | LC_ALL=C sort) > "$TMP/assets-nuevos"
  actual="$(sha256sum "$TMP/assets-nuevos" | cut -d ' ' -f 1)"

  AWS s3api list-objects-v2 --region "$REGION" --bucket "$bucket" --prefix assets/ --output json |
    python -c 'import json,sys; print("".join(o["Key"] + "\n" for o in json.load(sys.stdin).get("Contents", [])), end="")' |
    tr -d '\r' | LC_ALL=C sort > "$TMP/assets-publicados"
  existe="$(AWS s3api list-objects-v2 --region "$REGION" --bucket "$bucket" --prefix index.html \
    --query 'Contents[].Key' --output json |
    python -c 'import json,sys; print(int("index.html" in (json.load(sys.stdin) or [])))')"

  publicado=""
  previo=""
  if [ "$existe" = 1 ]; then
    AWS s3api head-object --region "$REGION" --bucket "$bucket" --key index.html --query Metadata --output json |
      python -c 'import json,sys; m=json.load(sys.stdin) or {}; print(m.get("assets-actual", ""), m.get("assets-anterior", ""))' \
      | tr -d '\r' > "$TMP/metadatos-assets"
    read -r publicado previo < "$TMP/metadatos-assets"
  fi

  if [ -z "$publicado" ]; then
    # La primera publicación con manifiestos conserva todos los assets de la versión antigua.
    anterior="$(sha256sum "$TMP/assets-publicados" | cut -d ' ' -f 1)"
    cp "$TMP/assets-publicados" "$TMP/assets-anteriores"
  else
    anterior="$publicado"
    # Un reintento con los mismos assets conserva el mismo predecesor.
    if [ "$publicado" = "$actual" ]; then anterior="$previo"; fi
    AWS s3 cp "$prefijo/$anterior.txt" - --region "$REGION" --only-show-errors > "$TMP/assets-anteriores"
  fi

  AWS s3 sync frontend/dist/assets "s3://$bucket/assets/" --region "$REGION" --only-show-errors \
    --cache-control 'public,max-age=31536000,immutable'
  if [ -z "$publicado" ]; then
    AWS s3 cp - "$prefijo/$anterior.txt" --region "$REGION" --only-show-errors < "$TMP/assets-anteriores"
  fi
  AWS s3 cp - "$prefijo/$actual.txt" --region "$REGION" --only-show-errors < "$TMP/assets-nuevos"
  AWS s3 cp frontend/dist/index.html "s3://$bucket/index.html" --region "$REGION" --only-show-errors \
    --cache-control 'no-cache' --content-type 'text/html; charset=utf-8' \
    --metadata "assets-actual=$actual,assets-anterior=$anterior"

  LC_ALL=C sort -u "$TMP/assets-nuevos" "$TMP/assets-anteriores" > "$TMP/assets-conservar"
  LC_ALL=C comm -23 "$TMP/assets-publicados" "$TMP/assets-conservar" > "$TMP/assets-obsoletos"
  while IFS= read -r asset; do
    AWS s3 rm "s3://$bucket/$asset" --region "$REGION" --only-show-errors
  done < "$TMP/assets-obsoletos"
}

if [ "$SOLO" = todo ] || [ "$SOLO" = frontend ]; then
  if [ -n "$COMPILANDO" ]; then
    paso "Esperando la compilación del frontend"
    wait "$COMPILANDO" || { COMPILANDO=""; tail -40 "$TMP/frontend.log" >&2; echo "Falló la compilación del frontend." >&2; exit 1; }
    COMPILANDO=""
    tail -3 "$TMP/frontend.log"
  else
    paso "Compilando el frontend para ${URL}"
    compilar_frontend
  fi
  BUCKET="$(salida frontend_bucket)"
  paso "Subiendo a s3://${BUCKET}"
  publicar_frontend "$BUCKET"
  INVALIDACION="$(AWS cloudfront create-invalidation --distribution-id "$(salida cloudfront_distribution_id)" --paths '/*' --query Invalidation.Id --output text)"
  echo "Invalidación de CloudFront ${INVALIDACION} en curso."
  if [ -n "${SGM_DEPLOY_OUTPUTS_FILE:-}" ]; then
    AWS cloudfront wait invalidation-completed --distribution-id "$(salida cloudfront_distribution_id)" --id "$INVALIDACION"
  fi
fi

# Terraform no espera la propagación de CloudFront (wait_for_deployment = false): se espera aquí.
DISTRIBUCION="$(salida cloudfront_distribution_id)"
if [ "$(AWS cloudfront get-distribution --id "$DISTRIBUCION" --query Distribution.Status --output text)" != Deployed ]; then
  paso "Esperando a que CloudFront termine de propagarse (solo la primera vez, 5-15 min)"
  AWS cloudfront wait distribution-deployed --id "$DISTRIBUCION"
fi

paso "Prueba de humo a través de CloudFront"
falla=0
revisar() { # descripción, URL, código esperado
  local codigo
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$2")" || true  # sin conexión, curl ya escribe 000
  if [ "$codigo" = "$3" ]; then echo "  ok   $1 ($codigo)"; else echo "  FALLA $1: esperaba $3 y llegó $codigo"; falla=1; fi
}
for s in academic evidence followup notifications audit reports chatbot; do
  revisar "${s}-service /health" "${URL}/api/v1/${s}/health" 200
done
revisar "API sin token responde 401" "${URL}/api/v1/academic/programas" 401
revisar "Frontend" "${URL}/" 200
revisar "Ruta de la SPA (/auth/callback)" "${URL}/auth/callback" 200
[ "$falla" = 0 ] || { echo "La prueba de humo falló." >&2; exit 1; }
printf '\nSGM está en %s   (despliegue: %s)\n' "$URL" "$(reloj)"
