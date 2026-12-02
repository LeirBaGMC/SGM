#!/usr/bin/env bash
# Falla si un mensaje de commit o descripción de PR tiene coautoría de IA
# (Co-Authored-By de una IA o firma "Generated with ...": claude, anthropic, copilot,
# chatgpt, openai, gpt, gemini, cursor, codeium, tabnine).
# No bloquea coautores humanos. Lo usan pre-commit y GitHub Actions.
#
# Modos:
#   verificar-sin-coautor-ia.sh archivo <ruta>   revisa un archivo (hook commit-msg)
#   verificar-sin-coautor-ia.sh rango <rango>    revisa los commits de un rango git,
#                                                p. ej. origin/develop..HEAD
#   verificar-sin-coautor-ia.sh stdin            revisa el texto recibido por stdin
set -uo pipefail

modo="${1:-}"
ias='claude|anthropic|copilot|chatgpt|openai|gpt|gemini|cursor|codeium|tabnine'
patron_coautor="^[[:space:]]*co-authored-by:.*($ias)"
patron_firma="generated (with|by)[^a-z]*(\\[)?($ias)"

revisar() {
  # Lee texto por stdin; ignora líneas de comentario de git (#)
  local texto
  texto="$(grep -v '^#' || true)"
  if printf '%s\n' "$texto" | grep -qiE "$patron_coautor"; then
    echo "ERROR: hay una línea Co-Authored-By de una IA. Quítala del mensaje." >&2
    return 1
  fi
  if printf '%s\n' "$texto" | grep -qiE "$patron_firma"; then
    echo "ERROR: hay una firma 'Generated with ...' de una IA. Quítala." >&2
    return 1
  fi
  return 0
}

case "$modo" in
  archivo)
    [ -f "${2:-}" ] || { echo "Uso: $0 archivo <ruta>" >&2; exit 2; }
    revisar < "$2"
    ;;
  rango)
    [ -n "${2:-}" ] || { echo "Uso: $0 rango <rango-git>" >&2; exit 2; }
    git log --format=%B "$2" | revisar
    ;;
  stdin)
    revisar
    ;;
  *)
    echo "Uso: $0 {archivo <ruta>|rango <rango>|stdin}" >&2
    exit 2
    ;;
esac
