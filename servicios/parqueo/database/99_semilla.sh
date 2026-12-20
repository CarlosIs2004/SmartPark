#!/bin/sh
# Loads the optional demo seed mounted at /semilla, only when SEMILLA=1
# (see the root docker-compose.yml). Kept out of database/*.sql on purpose:
# the tests and CI load every one of those files.
if [ "${SEMILLA:-0}" = "1" ]; then
  for archivo in /semilla/*.sql; do
    [ -e "$archivo" ] || continue
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$archivo" || exit 1
  done
fi
