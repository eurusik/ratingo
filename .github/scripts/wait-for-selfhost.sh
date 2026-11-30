#!/usr/bin/env bash
set -euo pipefail

container=$1
expected_ready_count=$2

while true; do
  logs=$(docker logs "$container" 2>&1 || true)
  ready_count=$(grep -c '"message":"stack.ready"' <<< "$logs" || true)
  if [ "$ready_count" -ge "$expected_ready_count" ]; then
    exit 0
  fi
  if grep -q '"message":"stack.failed"\|"message":"launcher.crashed"' <<< "$logs"; then
    echo "::error::$container failed to start"
    exit 1
  fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$container")" != true ]; then
    echo "::error::$container stopped before it was ready"
    exit 1
  fi
  sleep 2
done
