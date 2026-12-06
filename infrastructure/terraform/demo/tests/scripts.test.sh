#!/usr/bin/env bash
# Ejecuta los scripts contra dobles locales; nunca invoca Terraform ni AWS reales.
set -euo pipefail
repo_dir="$(cd "$(dirname "$0")/../../../.." && pwd)"
test_dir="$(mktemp -d)"
trap 'rm -rf -- "$test_dir"' EXIT
mkdir -p "$test_dir/scripts" "$test_dir/bin"
cp "$repo_dir/scripts/demo-up.sh" "$repo_dir/scripts/demo-down.sh" "$test_dir/scripts/"
cat > "$test_dir/scripts/tf.sh" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == demo ]] || exit 99
if [[ "$2" == output ]]; then
  case "$4" in
    cleanup_name|rds_identifier) echo sgm-demo ;;
    cleanup_region) echo us-east-1 ;;
    frontend_url) echo https://example.cloudfront.net ;;
    api_url) echo https://example.cloudfront.net/api/v1 ;;
    *) exit 98 ;;
  esac
else
  echo "$2" >> "$TEST_ACTIONS"
fi
STUB
cat > "$test_dir/scripts/aws.sh" <<'STUB'
#!/usr/bin/env bash
case "$TEST_MODE" in
  clean) echo 0 ;;
  orphan) if [[ "$*" == *describe-db-snapshots* ]]; then echo 1; else echo 0; fi ;;
  failure) exit 2 ;;
  invalid) echo None ;;
esac
STUB
printf '#!/usr/bin/env bash\nexit 0\n' > "$test_dir/bin/sleep"
chmod +x "$test_dir/bin/sleep"
export PATH="$test_dir/bin:$PATH" TEST_ACTIONS="$test_dir/actions"
export TEST_MODE=clean
bash "$test_dir/scripts/demo-up.sh" > "$test_dir/up"
grep -q 'https://example.cloudfront.net/api/v1' "$test_dir/up"
bash "$test_dir/scripts/demo-down.sh" > "$test_dir/down"
grep -q 'Demo destruida' "$test_dir/down"
for mode in orphan failure invalid; do
  export TEST_MODE="$mode"
  if bash "$test_dir/scripts/demo-down.sh" > "$test_dir/$mode" 2>&1; then
    echo "El script aceptó indebidamente el escenario $mode" >&2; exit 1
  fi
done
grep -q '^apply$' "$test_dir/actions"
[[ "$(grep -c '^destroy$' "$test_dir/actions")" == 4 ]]
echo 'Scripts: subida, limpieza, snapshot remanente, error AWS y salida inválida verificados.'
