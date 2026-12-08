#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

VENV_PYTHON="$ROOT_DIR/apps/intelligence/.venv/bin/python"
if [ ! -x "$VENV_PYTHON" ]; then
  echo "ERROR: Python virtual environment not found at apps/intelligence/.venv"
  echo "Run 'bash scripts/setup.sh' first."
  exit 1
fi

INTELLIGENCE_PORT="${INTELLIGENCE_PORT:-8000}"

PIDS=()

cleanup() {
  echo ""
  echo "==> Stopping ASPRAS services..."
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" >/dev/null 2>&1; then
      kill "$pid" >/dev/null 2>&1 || true
    fi
  done
  wait 2>/dev/null || true
}

trap cleanup INT TERM EXIT

echo "==> Starting ASPRAS services (Web: 3000, API: 4000, Intelligence: ${INTELLIGENCE_PORT})"

(cd "$ROOT_DIR/apps/intelligence" && "$VENV_PYTHON" -m uvicorn app.main:app --host 127.0.0.1 --port "$INTELLIGENCE_PORT" --reload) &
PIDS+=($!)

pnpm --filter @aspras/api dev &
PIDS+=($!)

pnpm --filter @aspras/web dev &
PIDS+=($!)

wait
