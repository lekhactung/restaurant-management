#!/usr/bin/env bash
# Only run against the disposable CI Postgres container.
set -euo pipefail
: "${POSTGRES_CONTAINER:?Set the disposable Postgres container}"
rate_test_dir=$(mktemp -d)
pids=()
for attempt in $(seq 1 24); do
  docker exec "$POSTGRES_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -At -c \
    "select public.consume_rate_limits('[{\"scope\":\"concurrent_test\",\"subject_hash\":\"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee\",\"max_requests\":5,\"window_seconds\":86400}]')->>'allowed';" \
    > "$rate_test_dir/$attempt.out" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
admitted=$(cat "$rate_test_dir"/*.out | tr -d '\r' | grep -cx true || true)
if [ "$admitted" != 5 ]; then
  echo "Expected exactly 5 admitted concurrent requests, received $admitted"
  exit 1
fi
docker exec "$POSTGRES_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 -c \
  "do \$\$ begin assert (select hits = 5 from public.rate_limit_counters where scope = 'concurrent_test'), 'Concurrent requests exceeded the cap'; end; \$\$;"
