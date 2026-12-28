#!/usr/bin/env bash
# Lab 04: start PostgreSQL and Mailpit, apply 03_auth.sql and 04_cuentas.sql to the development
# database and create/migrate the test-only database biblioteca_test.
# Linux equivalent of lab04-kit/preparar-db.ps1. Run from anywhere.
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
cd "$raiz"

docker compose up -d postgres mailpit
pg="$(docker compose ps -q postgres)"
[ -n "$pg" ] || { echo "PostgreSQL container not found" >&2; exit 1; }

until docker exec "$pg" pg_isready -U biblioteca -d biblioteca_db >/dev/null 2>&1; do sleep 1; done

psql_en() { docker exec -i "$pg" psql -U biblioteca -d "$1" -v ON_ERROR_STOP=1 -q; }

echo "Applying 03_auth.sql and 04_cuentas.sql to biblioteca_db..."
psql_en biblioteca_db < database/03_auth.sql
psql_en biblioteca_db < database/04_cuentas.sql

existe="$(docker exec "$pg" psql -U biblioteca -d postgres -tAc \
  "SELECT 1 FROM pg_database WHERE datname='biblioteca_test'")"
if [ "$existe" != "1" ]; then
  echo "Creating biblioteca_test and importing 01_schema.sql..."
  docker exec "$pg" createdb -U biblioteca biblioteca_test
  psql_en biblioteca_test < database/01_schema.sql
else
  echo "biblioteca_test already exists; 01_schema.sql is not imported again."
fi

echo "Applying 03_auth.sql and 04_cuentas.sql to biblioteca_test..."
psql_en biblioteca_test < database/03_auth.sql
psql_en biblioteca_test < database/04_cuentas.sql

echo "Databases ready. Mailpit UI: http://localhost:8025"
