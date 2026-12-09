#!/usr/bin/env bash
# Forward in-cluster Postgres, Redis, the API, the Console and the realtime app to localhost.
#   ./port-forward.sh            # all five
#   ./port-forward.sh postgres   # postgres only
#   ./port-forward.sh redis      # redis only
#   ./port-forward.sh api        # api only
#   ./port-forward.sh console    # console only
#   ./port-forward.sh realtime   # realtime app only
#   POSTGRES_LOCAL_PORT=5433 ./port-forward.sh   # if 5432 is already taken
#   CONSOLE_LOCAL_PORT=8889 ./port-forward.sh console   # if `pnpm dev` holds 8888
#
# API: localhost:9999 -> api-service:9999 (api-service in api.tf, port from var.api_port).
# The Console calls the API at http://localhost:9999 (apps/console/.env.development).
# Console: localhost:8888 -> console-service:8888 (console-service in console.tf).
# Realtime: localhost:9996 -> realtime-service:9996 (realtime-service in realtime.tf); one instance only.
set -euo pipefail

namespace="${NAMESPACE:-dev}"
target="${1:-all}"

postgres_local="${POSTGRES_LOCAL_PORT:-5432}"
redis_local="${REDIS_LOCAL_PORT:-6379}"
api_local="${API_LOCAL_PORT:-9999}"
api_remote="${API_REMOTE_PORT:-9999}"
console_local="${CONSOLE_LOCAL_PORT:-8888}"
console_remote="${CONSOLE_REMOTE_PORT:-8888}"
realtime_local="${REALTIME_LOCAL_PORT:-9996}"
realtime_remote="${REALTIME_REMOTE_PORT:-9996}"

pids=()

cleanup() {
  local pid
  for pid in "${pids[@]+"${pids[@]}"}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT INT TERM

forward() {
  local service="$1"
  local local_port="$2"
  local remote_port="$3"

  echo "Forwarding ${namespace}/${service}:${remote_port} -> 127.0.0.1:${local_port}"
  kubectl --namespace "$namespace" port-forward \
    "svc/${service}" \
    "${local_port}:${remote_port}" \
    --address 127.0.0.1 &
  pids+=("$!")
}

case "$target" in
  all)
    forward postgres-service "$postgres_local" 5432
    forward redis-service "$redis_local" 6379
    forward api-service "$api_local" "$api_remote"
    forward console-service "$console_local" "$console_remote"
    forward realtime-service "$realtime_local" "$realtime_remote"
    ;;
  postgres)
    forward postgres-service "$postgres_local" 5432
    ;;
  redis)
    forward redis-service "$redis_local" 6379
    ;;
  api)
    forward api-service "$api_local" "$api_remote"
    ;;
  console)
    forward console-service "$console_local" "$console_remote"
    ;;
  realtime)
    forward realtime-service "$realtime_local" "$realtime_remote"
    ;;
  *)
    echo "Usage: $0 [all|postgres|redis|api|console|realtime]" >&2
    exit 1
    ;;
esac

echo "Stop with Ctrl-C."
wait
