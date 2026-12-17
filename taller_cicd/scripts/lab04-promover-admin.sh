#!/usr/bin/env bash
# Lab 04 (F18): grants ADMINISTRADOR to an existing user in the local
# development database (biblioteca_db), keeping its current roles.
# Linux equivalent of lab04-kit/promover-admin.ps1. Local demo only.
# Usage: scripts/lab04-promover-admin.sh <username>
set -euo pipefail

username="${1:?Usage: $0 <username>}"
if [[ ! "$username" =~ ^[a-zA-Z0-9._-]{4,30}$ ]]; then
  echo "Invalid username: $username" >&2
  exit 1
fi

cd "$(dirname "$0")/.."

psql_db() {
  docker compose exec -T postgres psql -U biblioteca -d biblioteca_db \
    -v ON_ERROR_STOP=1 -v username="$username" -qtA "$@"
}

existe=$(psql_db <<'SQL'
SELECT count(*) FROM usuario WHERE username = :'username';
SQL
)
if [[ "$existe" != "1" ]]; then
  echo "User not found: $username" >&2
  exit 1
fi

psql_db <<'SQL'
INSERT INTO usuario_rol (id_usuario, id_rol)
SELECT u.id_usuario, r.id_rol
FROM usuario u, rol r
WHERE u.username = :'username' AND r.nombre = 'ADMINISTRADOR'
ON CONFLICT (id_usuario, id_rol) DO UPDATE SET estado = TRUE;
SQL
echo "ADMINISTRADOR granted to $username"
