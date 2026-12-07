#!/usr/bin/env bash
# Revisión previa al despliegue: SOLO LEE, no crea ni borra nada en AWS.
# Córrela la víspera y el mismo día antes de demo-todo.sh: cada problema que encuentra aquí
# es uno que no aparece a mitad del despliegue.
# Uso: bash scripts/demo-revisar.sh
set -uo pipefail
cd "$(dirname "$0")/.."
AWS() { bash scripts/aws.sh "$@" 2>/dev/null | tr -d '\r'; }
REGION="${AWS_REGION:-us-east-1}"
fallas=0
avisos=0
ok() { printf '  ok     %s\n' "$*"; }
falla() { printf '  FALLA  %s\n' "$*"; fallas=$((fallas + 1)); }
aviso() { printf '  aviso  %s\n' "$*"; avisos=$((avisos + 1)); }

echo "==> Herramientas locales"
if docker info >/dev/null 2>&1; then ok "Docker está corriendo"; else falla "Docker no responde: abre Docker Desktop (Terraform y las imágenes lo usan)"; fi
command -v python >/dev/null 2>&1 && ok "python disponible" || falla "Falta python en el PATH (demo-deploy.sh lo usa para leer JSON)"
[ -d frontend/node_modules ] && ok "frontend/node_modules instalado" || aviso "Falta frontend/node_modules: demo-deploy.sh hará npm ci (+1-2 min). Adelántalo: (cd frontend && npm ci)"
[ -f infrastructure/terraform/demo/terraform.tfvars ] && ok "terraform.tfvars de la demo existe" || falla "Falta infrastructure/terraform/demo/terraform.tfvars (copia el .example)"

echo "==> Cuenta AWS"
CUENTA="$(AWS sts get-caller-identity --query Account --output text)"
if [[ "$CUENTA" =~ ^[0-9]{12}$ ]]; then ok "Credenciales válidas"; else falla "Sin credenciales AWS: corre aws configure (o aws sso login)"; fi

if [[ "$CUENTA" =~ ^[0-9]{12}$ ]]; then
  BUCKET="sgm-tfstate-${CUENTA}"
  AWS s3api head-bucket --bucket "$BUCKET" >/dev/null && ok "Bucket de estado de Terraform" || falla "No existe el bucket de estado: bash scripts/aws-bootstrap.sh"
  AWS s3api head-object --bucket "$BUCKET" --key permanent/terraform.tfstate >/dev/null &&
    ok "Capa permanente aplicada (Cognito, ECR, SES)" || falla "No hay estado de la capa permanente: bash scripts/tf.sh permanent apply"
  if AWS s3api head-object --bucket "$BUCKET" --key demo/terraform.tfstate >/dev/null; then
    instancia="$(AWS ec2 describe-instances --region "$REGION" --filters Name=tag:Proyecto,Values=SGM Name=tag:Capa,Values=demo Name=instance-state-name,Values=running --query 'Reservations[].Instances[].InstanceId' --output text)"
    if [ -n "$instancia" ]; then
      aviso "La demo YA está creada (EC2 ${instancia}). No hace falta demo-up: usa SOLO=humo bash scripts/demo-deploy.sh"
    else
      ok "Hay estado de demo pero sin EC2 corriendo (demo-up la recreará)"
    fi
  else
    ok "No hay demo creada (demo-up la crea desde cero)"
  fi

  echo "==> Imágenes en ECR"
  TAG="${IMAGE_TAG:-$(git log -1 --format=%h --abbrev=12 -- services packages infrastructure/nginx package.json package-lock.json)}"
  faltan=()
  for img in academic-service evidence-service followup-service notifications-service audit-service reports-service chatbot-service nginx; do
    AWS ecr describe-images --region "$REGION" --repository-name "sgm/${img}" --image-ids "imageTag=${TAG}" --query 'imageDetails[0].imageTags[0]' --output text >/dev/null || faltan+=("$img")
  done
  if [ "${#faltan[@]}" -eq 0 ]; then ok "Las 8 imágenes con etiqueta ${TAG} ya están en ECR"; else { [ "${#faltan[@]}" -eq 8 ] && cmd="bash scripts/demo-images.sh" || cmd="bash scripts/demo-images.sh ${faltan[*]}"; falla "Faltan imágenes ${TAG}: ${faltan[*]} → ${cmd}"; }; fi
  if [ -n "$(git status --porcelain -- services packages infrastructure/nginx package.json package-lock.json)" ]; then
    aviso "Hay cambios sin commit en el código de las imágenes: no estarán en la etiqueta ${TAG}"
  fi

  echo "==> Correo (SES)"
  IDENTIDADES="$(AWS ses list-identities --region "$REGION" --identity-type EmailAddress --query Identities --output text)"
  if [ -n "$IDENTIDADES" ] && AWS ses get-identity-verification-attributes --region "$REGION" --identities $IDENTIDADES --output json |
    python -c 'import json,sys; v=json.load(sys.stdin)["VerificationAttributes"]; sys.exit(0 if any(x["VerificationStatus"]=="Success" for x in v.values()) else 1)'; then
    ok "Hay un remitente SES verificado"
  else
    falla "Ningún correo SES verificado: abre el enlace que AWS envió o define MAIL_FROM"
  fi

  echo "==> Cuotas que pueden frenar el apply"
  vcpus="$(AWS service-quotas get-service-quota --region "$REGION" --service-code ec2 --quota-code L-1216C47A --query 'Quota.Value' --output text)"
  if [[ "$vcpus" =~ ^[0-9.]+$ ]] && [ "${vcpus%.*}" -ge 2 ]; then ok "Cuota de vCPU on-demand: ${vcpus%.*}"; else aviso "No se pudo leer la cuota de vCPU (t3.medium necesita 2)"; fi
fi

echo
if [ "$fallas" -gt 0 ]; then
  echo "Hay ${fallas} falla(s) y ${avisos} aviso(s). Corrígelas antes de desplegar."
  exit 1
fi
echo "Todo listo para desplegar (${avisos} aviso(s))."
