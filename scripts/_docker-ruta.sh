# Convierte una ruta a un formato que Docker Desktop entiende (Git Bash en Windows usa /c/...).
ruta_docker() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s' "$1"; fi
}
export MSYS_NO_PATHCONV=1
