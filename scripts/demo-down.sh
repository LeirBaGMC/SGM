#!/usr/bin/env bash
# Destruye demo, nunca permanent. No borra automáticamente recursos ajenos al estado.
set -euo pipefail
cd "$(dirname "$0")/.."
demo_name="$(bash scripts/tf.sh demo output -raw cleanup_name | tr -d '\r')"
demo_region="$(bash scripts/tf.sh demo output -raw cleanup_region | tr -d '\r')"
db_id="$(bash scripts/tf.sh demo output -raw rds_identifier | tr -d '\r')"
[[ "$demo_name" =~ ^[a-z][a-z0-9-]{2,23}$ ]] || { echo 'Nombre de demo inválido en el estado.' >&2; exit 1; }
[[ "$db_id" == "$demo_name" ]] || { echo 'El identificador RDS no coincide con la demo.' >&2; exit 1; }
[[ "$demo_region" =~ ^[a-z]{2}-[a-z]+-[0-9]+$ ]] || { echo 'Región inválida en el estado.' >&2; exit 1; }
bash scripts/tf.sh demo destroy "$@"
aws_demo() { bash scripts/aws.sh --region "$demo_region" "$@"; }
for attempt in {1..12}; do
  ec2_count="$(aws_demo ec2 describe-instances --filters "Name=tag:Proyecto,Values=SGM" "Name=tag:Capa,Values=demo" "Name=tag:Demo,Values=$demo_name" "Name=instance-state-name,Values=pending,running,shutting-down,stopping,stopped" --query 'length(Reservations[].Instances[])' --output text | tr -d '\r')"
  rds_count="$(aws_demo rds describe-db-instances --query "length(DBInstances[?DBInstanceIdentifier=='$db_id'])" --output text | tr -d '\r')"
  snapshot_count="$(aws_demo rds describe-db-snapshots --db-instance-identifier "$db_id" --query 'length(DBSnapshots)' --output text | tr -d '\r')"
  backup_count="$(aws_demo rds describe-db-instance-automated-backups --query "length(DBInstanceAutomatedBackups[?DBInstanceIdentifier=='$db_id'])" --output text | tr -d '\r')"
  eip_count="$(aws_demo ec2 describe-addresses --filters "Name=tag:Proyecto,Values=SGM" "Name=tag:Capa,Values=demo" "Name=tag:Demo,Values=$demo_name" --query 'length(Addresses)' --output text | tr -d '\r')"
  for value in "$ec2_count" "$rds_count" "$snapshot_count" "$backup_count" "$eip_count"; do
    [[ "$value" =~ ^[0-9]+$ ]] || { echo 'AWS devolvió un resultado no verificable.' >&2; exit 1; }
  done
  if (( ec2_count + rds_count + snapshot_count + backup_count + eip_count == 0 )); then
    echo "Demo destruida: sin EC2, RDS, snapshots, backups retenidos ni IPs elásticas de $demo_name en $demo_region."
    exit 0
  fi
  printf 'Verificación %s/12: EC2=%s RDS=%s snapshots=%s backups=%s EIP=%s\n' "$attempt" "$ec2_count" "$rds_count" "$snapshot_count" "$backup_count" "$eip_count"
  if (( attempt < 12 )); then sleep 10; fi
done
echo 'Quedan recursos de la demo. Revisa los identificadores y etiquetas; no se borraron recursos fuera de Terraform.' >&2
exit 1
