#!/usr/bin/env bash
# Crea (una sola vez) el bucket S3 donde Terraform guarda su estado.
# Uso: bash scripts/aws-bootstrap.sh
set -euo pipefail
cd "$(dirname "$0")/.."
REGION="${AWS_REGION:-us-east-1}"
CUENTA="$(bash scripts/aws.sh sts get-caller-identity --query Account --output text | tr -d '\r')"
BUCKET="sgm-tfstate-${CUENTA}"
echo "Cuenta AWS: ${CUENTA}  Región: ${REGION}  Bucket: ${BUCKET}"

if bash scripts/aws.sh s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  echo "El bucket ya existe. Nada que hacer."
else
  bash scripts/aws.sh s3api create-bucket --bucket "$BUCKET" --region "$REGION" >/dev/null
  bash scripts/aws.sh s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
  bash scripts/aws.sh s3api put-bucket-encryption --bucket "$BUCKET" \
    --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  bash scripts/aws.sh s3api put-public-access-block --bucket "$BUCKET" \
    --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  echo "Bucket creado: ${BUCKET}"
fi
