#!/bin/bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"

PORT="${PORT:-8787}"
while command -v lsof >/dev/null 2>&1 && lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

URL="http://127.0.0.1:${PORT}/index.html"
if command -v open >/dev/null 2>&1; then
  open "$URL"
fi

echo "Learning Adaptation Lab running at $URL"
echo "Press Ctrl-C to stop the local server."
python3 -m http.server "$PORT"
