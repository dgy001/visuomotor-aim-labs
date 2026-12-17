#!/bin/sh
cd "$(dirname "$0")" || exit 1

PORT="${PORT:-8123}"

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required to run the local static server."
  exit 1
fi

echo "Feedback Correction Trainer"
echo "Serving http://127.0.0.1:${PORT}"
echo "Press Ctrl-C to stop."
python3 -m http.server "${PORT}"
