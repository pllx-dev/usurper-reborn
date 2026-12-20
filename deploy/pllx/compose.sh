#!/usr/bin/env bash
# Wrapper: docker compose with the Parallax overlay. Usage: deploy/pllx/compose.sh up -d --build
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
[[ -f deploy/pllx/.env ]] || { echo "missing deploy/pllx/.env (copy .env.example)" >&2; exit 1; }
[[ -f deploy/pllx/secrets/usurper.env ]] || { echo "missing deploy/pllx/secrets/usurper.env (BALANCE_PASS=...)" >&2; exit 1; }
exec docker compose -p usurper --env-file deploy/pllx/.env \
  -f docker-compose.yml -f deploy/pllx/compose.override.yml "$@"
