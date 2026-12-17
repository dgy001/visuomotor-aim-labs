#!/bin/zsh
set -e

cd "$(dirname "$0")"
PORT=8766

if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://127.0.0.1:$PORT"
  echo "Server already running on http://127.0.0.1:$PORT"
  exit 0
fi

open "http://127.0.0.1:$PORT"
python3 -m http.server "$PORT"
