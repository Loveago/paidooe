#!/usr/bin/env bash
# Background worker for TopUpGH Bulk MTN Number Verification Queue.
# Runs as a single PM2 process (`toppify-bulk-worker`) on the VPS so queued jobs
# continue checking 500 numbers every 12s (2,500/min = 5 req/min) even when the browser is closed.

set -u

APP_DIR="${APP_DIR:-/var/www/toppify}"
PORT="${PORT:-3000}"
INTERVAL_SECONDS="${TOPUPGH_WORKER_INTERVAL:-12}"
URL="http://127.0.0.1:${PORT}/api/admin/mtn-verification/bulk-check/tick"
QUEUE_FLUSH_URL="http://127.0.0.1:${PORT}/api/admin/provider-apis/topupgh-queue"

while true; do
  SECRET=""
  if [ -f "${APP_DIR}/.env" ]; then
    SECRET="$(grep -E '^INTERNAL_CRON_SECRET=' "${APP_DIR}/.env" | tail -n1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" | tr -d '\r')"
  fi

  if [ -n "$SECRET" ]; then
    curl -sS --max-time 60 -X POST "$URL" \
      -H "Content-Type: application/json" \
      -H "x-internal-cron-secret: ${SECRET}" \
      -d '{}' >/dev/null 2>&1 || true

    # Auto-dispatch any TopUpGH timer-queued orders once their timer expires
    curl -sS --max-time 60 -X POST "$QUEUE_FLUSH_URL" \
      -H "Content-Type: application/json" \
      -H "x-internal-cron-secret: ${SECRET}" \
      -d '{}' >/dev/null 2>&1 || true
  fi

  sleep "$INTERVAL_SECONDS"
done
