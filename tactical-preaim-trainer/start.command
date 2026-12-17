#!/bin/zsh
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-4173}"
echo "Serving Tactical Pre-Aim Trainer at http://localhost:${PORT}/"
python3 -m http.server "$PORT"
