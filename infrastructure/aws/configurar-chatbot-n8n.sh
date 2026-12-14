#!/usr/bin/env bash
# Se ejecuta como root en la EC2 de SGM, que lee únicamente el secreto asignado a su rol.
set -euo pipefail

region="${1:?Falta la región de AWS}"
secret_id="${2:?Falta el secreto del webhook de n8n}"

umask 077
archivo="$(mktemp /opt/sgm/.chatbot-n8n.XXXXXX)"
trap 'rm -f -- "$archivo"' EXIT

aws secretsmanager get-secret-value --region "$region" --secret-id "$secret_id" \
  --query SecretString --output text |
  python3 -c '
import json
import re
import sys

secreto = json.load(sys.stdin)
url = secreto.get("N8N_WEBHOOK_URL", "")
token = secreto.get("N8N_WEBHOOK_TOKEN", "")
if not isinstance(url, str) or not re.fullmatch(r"https://[A-Za-z0-9][A-Za-z0-9.:-]*/[A-Za-z0-9/_-]+", url):
    raise SystemExit("El secreto debe contener la URL HTTPS del webhook")
if not isinstance(token, str) or not re.fullmatch(r"[0-9a-f]{64}", token):
    raise SystemExit("El secreto debe contener un token de 64 caracteres hexadecimales")
print("N8N_WEBHOOK_URL=" + url)
print("N8N_WEBHOOK_TOKEN=" + token)
' > "$archivo"

mv -f -- "$archivo" /opt/sgm/chatbot-n8n.env
