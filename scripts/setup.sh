#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> ASPRAS Phase 00 Setup"

# 1. Verify prerequisites
check_cmd() {
  local cmd="$1"
  local label="$2"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: $label ($cmd) is not installed or not in PATH."
    return 1
  fi
}

check_cmd node "Node.js 22 LTS (>= 22.12)"
check_cmd pnpm "pnpm"

NODE_VERSION="$(node -v | sed 's/^v//')"
NODE_MAJOR="$(echo "$NODE_VERSION" | cut -d. -f1)"
NODE_MINOR="$(echo "$NODE_VERSION" | cut -d. -f2)"
if [ "$NODE_MAJOR" -lt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 12 ]; }; then
  echo "WARNING: Node.js $NODE_VERSION detected; recommended version is >= 22.12 LTS."
fi

PYTHON_BIN="${PYTHON_BIN:-}"
if [ -z "$PYTHON_BIN" ]; then
  if command -v python3.12 >/dev/null 2>&1; then
    PYTHON_BIN="python3.12"
  elif command -v python3.11 >/dev/null 2>&1; then
    PYTHON_BIN="python3.11"
  elif command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
  else
    echo "ERROR: Python 3 is not installed or not in PATH."
    exit 1
  fi
fi

PYTHON_VERSION="$("$PYTHON_BIN" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}")')"
PYTHON_MINOR="$("$PYTHON_BIN" -c 'import sys; print(sys.version_info.minor)')"
echo "    Node.js: v$NODE_VERSION"
echo "    pnpm:    $(pnpm -v)"
echo "    Python:  $PYTHON_VERSION ($PYTHON_BIN)"
if [ "$PYTHON_MINOR" -lt 11 ]; then
  echo "WARNING: Python 3.11 or 3.12 is recommended for full ML dependency compatibility."
fi

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  echo "    Docker:  $(docker --version)"
else
  echo "WARNING: Docker Desktop / Docker Compose v2 is not available."
  echo "         Install and start Docker Desktop on macOS to run PostgreSQL + pgvector."
fi

# 2. Create missing local environment files without overwriting existing ones
echo ""
echo "==> Checking local environment files"
for target in ".env" "apps/web/.env" "apps/api/.env" "apps/intelligence/.env"; do
  if [ ! -f "$target" ]; then
    cp "${target}.example" "$target"
    echo "    Created $target from ${target}.example"
  else
    echo "    Preserved existing $target"
  fi
done

# 3. Install JavaScript workspace dependencies
echo ""
echo "==> Installing JavaScript dependencies via pnpm"
pnpm install

# 4. Generate Prisma client
echo ""
echo "==> Generating Prisma client"
pnpm db:generate

# 5. Create Python virtual environment if missing and install dependencies
echo ""
echo "==> Configuring Python intelligence virtual environment"
VENV_DIR="apps/intelligence/.venv"
if [ ! -d "$VENV_DIR" ]; then
  "$PYTHON_BIN" -m venv "$VENV_DIR"
  echo "    Created $VENV_DIR"
else
  echo "    Reusing existing $VENV_DIR"
fi

REQ_FILE="${INTELLIGENCE_REQUIREMENTS:-apps/intelligence/requirements.txt}"
echo "    Installing Python packages from $REQ_FILE"
"$VENV_DIR/bin/python" -m pip install --upgrade pip
"$VENV_DIR/bin/python" -m pip install -r "$REQ_FILE"

# 6. Next steps
echo ""
echo "==> Setup complete!"
echo ""
echo "Next steps for PostgreSQL + pgvector:"
echo "  1. Ensure Docker Desktop is running."
echo "  2. Start PostgreSQL:        pnpm db:up"
echo "  3. Wait until healthy:      docker compose ps"
echo "  4. Apply Prisma migrations: pnpm db:migrate"
echo ""
echo "Start the development servers:"
echo "  - Web + API:                pnpm dev"
echo "  - Intelligence only:        pnpm dev:intelligence"
echo "  - All three services:       pnpm dev:all"
