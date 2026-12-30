#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ML_DIR="$ROOT_DIR/ml-service"
FRONTEND_DIR="$ROOT_DIR/frontend"
PYTHON_BIN="$ML_DIR/.venv/bin/python"

# Ensure local Node install is found if not already in PATH
export PATH="/Users/irshadali/.local/node/bin:$HOME/.local/node/bin:$PATH"

if [[ ! -x "$PYTHON_BIN" ]]; then
  echo "Error: Python virtual environment missing at $PYTHON_BIN"
  echo "Create it with:"
  echo "  python3.11 -m venv ml-service/.venv && ml-service/.venv/bin/pip install -r ml-service/requirements.txt"
  exit 1
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "Error: frontend/node_modules missing. Run: cd frontend && npm install"
  exit 1
fi

for port in 8000 3000; do
  if lsof -i ":$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Warning: port $port is already in use:"
    lsof -i ":$port" -sTCP:LISTEN || true
    echo "Stop the conflicting process or verify it is the expected server."
    exit 1
  fi
done

ML_PID=""
FE_PID=""

cleanup() {
  echo ""
  echo "Shutting down Anti Proxy Era..."
  [[ -n "$FE_PID" ]] && kill "$FE_PID" 2>/dev/null || true
  [[ -n "$ML_PID" ]] && kill "$ML_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Starting Python ML API on http://localhost:8000 ..."
(
  cd "$ML_DIR"
  exec "$PYTHON_BIN" -m uvicorn main:app --host 0.0.0.0 --port 8000
) &
ML_PID=$!

MODE="${1:-prod}"
if [[ "$MODE" == "--dev" || "$MODE" == "dev" ]]; then
  echo "Starting Next.js frontend (dev) on http://localhost:3000 ..."
  (
    cd "$FRONTEND_DIR"
    exec npm run dev -- --port 3000
  ) &
else
  if [[ ! -d "$FRONTEND_DIR/.next" ]]; then
    echo "Building frontend production bundle first..."
    (cd "$FRONTEND_DIR" && npm run build)
  fi
  echo "Starting Next.js frontend (prod) on http://localhost:3000 ..."
  (
    cd "$FRONTEND_DIR"
    exec npm run start -- --port 3000
  ) &
fi
FE_PID=$!

echo ""
echo "  Frontend:  http://localhost:3000"
echo "  ML API:    http://localhost:8000/health"
echo "  API Docs:  http://localhost:8000/docs"
echo ""
echo "Press Ctrl+C to stop both servers."

wait "$ML_PID" "$FE_PID"
