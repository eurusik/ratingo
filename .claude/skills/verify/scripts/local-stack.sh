#!/usr/bin/env bash
set -euo pipefail

ROOT=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
SCRIPTS="$ROOT/.claude/skills/verify/scripts"
STATE=${RATINGO_STACK_DIR:-/tmp/ratingo-stack}
PG_PORT=5439
REDIS_PORT=6389
API_PORT=3001
STOREFRONT_PORT=3003
DB_USER=ratingo
DB_NAME=ratingo_v2
START_TIMEOUT_SECONDS=90

usage() {
  echo "Usage: $0 up [production] | down | sql [psql arguments]" >&2
  exit 1
}

pg_bin() { find /usr/lib/postgresql -maxdepth 2 -name bin 2>/dev/null | sort -V | tail -1; }

as_pg_owner() {
  if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi
}

sql() { psql -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -p "$PG_PORT" -U "$DB_USER" "$@"; }

require_free_port() {
  if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$1"; then
    echo "Port $1 is already in use. Stop that process yourself if it is yours, or use it as it is." >&2
    exit 1
  fi
}

wait_for() {
  local name=$1 url=$2 log=$3
  for _ in $(seq "$START_TIMEOUT_SECONDS"); do
    if curl -s -o /dev/null --max-time 20 "$url"; then return 0; fi
    sleep 1
  done
  echo "$name did not answer at $url. Last log lines:" >&2
  tail -20 "$log" >&2
  exit 1
}

start_in_background() {
  local name=$1
  shift
  setsid nohup "$@" >"$STATE/$name.log" 2>&1 &
  echo $! >"$STATE/$name.pid"
}

write_env() {
  local secret
  rm -f "$STATE/viewer-session.json"
  secret=$(openssl rand -hex 32)
  cat >"$STATE/api.env" <<ENV
export NODE_ENV=development
export DATABASE_URL=postgresql://$DB_USER@127.0.0.1:$PG_PORT/$DB_NAME
export REDIS_URL=redis://127.0.0.1:$REDIS_PORT
export PORT=$API_PORT
export API_LISTEN_HOST=127.0.0.1
export APP_ROLE=api
export SCHEDULER_ENABLED=false
export TMDB_API_KEY=${TMDB_API_KEY:-local-placeholder}
export OWN_IMAGE_BASE_URL=http://localhost:$API_PORT/api/media-images
export MEDIA_UPLOADS_DIR=$STATE/media-uploads
export CORS_ORIGIN=http://localhost:$STOREFRONT_PORT
export ACCESS_TOKEN_SECRET=$secret
export REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)
ENV
}

start_storefront() {
  unset PORT NODE_ENV
  export NEXT_PUBLIC_API_URL="http://localhost:$API_PORT" NEXT_PUBLIC_NAVIGATION_DEBUG=${NEXT_PUBLIC_NAVIGATION_DEBUG:-false}
  cd "$ROOT/apps/storefront"
  if [ "$1" = production ]; then
    npx next build >"$STATE/storefront-build.log" 2>&1 || { tail -20 "$STATE/storefront-build.log" >&2; exit 1; }
    start_in_background storefront npx next start -p "$STOREFRONT_PORT"
  else
    start_in_background storefront npx next dev -p "$STOREFRONT_PORT"
  fi
}

up() {
  local mode=$1
  case "$mode" in dev | production) ;; *) usage ;; esac
  require_free_port "$API_PORT"
  require_free_port "$STOREFRONT_PORT"
  local bin
  bin=$(pg_bin || true)
  [ -n "$bin" ] || { echo 'PostgreSQL binaries not found' >&2; exit 1; }
  mkdir -p "$STATE"
  if [ ! -d "$STATE/pg" ]; then
    mkdir "$STATE/pg"
    if [ "$(id -u)" = 0 ]; then chown postgres "$STATE/pg"; fi
    as_pg_owner "$bin/initdb -D $STATE/pg -U $DB_USER --auth=trust >/dev/null"
  fi
  as_pg_owner "$bin/pg_ctl -D $STATE/pg -o '-p $PG_PORT -k /tmp -c listen_addresses=127.0.0.1' -l $STATE/pg/server.log -w start >/dev/null"
  sql -d postgres -tc "select 1 from pg_database where datname='$DB_NAME'" | grep -q 1 ||
    sql -d postgres -c "create database $DB_NAME"
  redis-server --daemonize yes --bind 127.0.0.1 --port "$REDIS_PORT" --save '' --dir "$STATE" >/dev/null

  write_env
  . "$STATE/api.env"
  cd "$ROOT"
  npm run db:migrate --workspace=api >"$STATE/migrate.log" 2>&1 || { tail -20 "$STATE/migrate.log" >&2; exit 1; }
  sql -d "$DB_NAME" -f "$SCRIPTS/seed.sql"
  npm run build --workspace=api >"$STATE/build.log" 2>&1 || { tail -20 "$STATE/build.log" >&2; exit 1; }
  (cd apps/api && start_in_background api node dist/src/main.js)
  wait_for API "http://127.0.0.1:$API_PORT/api/health" "$STATE/api.log"
  start_storefront "$mode"
  wait_for Storefront "http://127.0.0.1:$STOREFRONT_PORT/offline" "$STATE/storefront.log"
  echo "Storefront http://localhost:$STOREFRONT_PORT, API http://localhost:$API_PORT/api, logs in $STATE"
}

down() {
  for name in storefront api; do
    if [ -f "$STATE/$name.pid" ]; then
      kill -- "-$(cat "$STATE/$name.pid")" 2>/dev/null || true
      rm "$STATE/$name.pid"
    fi
  done
  redis-cli -p "$REDIS_PORT" shutdown nosave 2>/dev/null || true
  if [ -f "$STATE/pg/postmaster.pid" ]; then
    as_pg_owner "$(pg_bin)/pg_ctl -D $STATE/pg -m fast stop >/dev/null" || true
  fi
}

case "${1:-}" in
  up) up "${2:-dev}" ;;
  down) down ;;
  sql) sql -d "$DB_NAME" "${@:2}" ;;
  *) usage ;;
esac
