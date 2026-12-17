#!/bin/zsh
cd "$(dirname "$0")" || exit 1

PORT="${PORT:-8057}"
URL="http://127.0.0.1:${PORT}/index.html"

echo "Starting Firing Timing Trainer at ${URL}"
python3 -m http.server "${PORT}" &
SERVER_PID=$!

sleep 1
open "${URL}"

trap 'kill "${SERVER_PID}" 2>/dev/null' INT TERM EXIT
wait "${SERVER_PID}"
