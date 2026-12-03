#!/usr/bin/env bash
# Database per Service: una base y un usuario por servicio, sin acceso cruzado.
set -euo pipefail
: "${DB_SERVICES_PASSWORD:?Falta DB_SERVICES_PASSWORD}"
for db in academic evidence followup notifications audit reports chatbot; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<SQL
CREATE ROLE ${db} LOGIN PASSWORD '${DB_SERVICES_PASSWORD}';
CREATE DATABASE ${db} OWNER ${db};
REVOKE ALL ON DATABASE ${db} FROM PUBLIC;
SQL
done
# El chatbot guarda vectores (pgvector). La extensión la crea el superusuario.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname chatbot -c "CREATE EXTENSION IF NOT EXISTS vector;"
