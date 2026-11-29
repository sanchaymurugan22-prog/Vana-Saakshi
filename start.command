#!/bin/bash
# Double-click on a Mac to start Vana Saakshi
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get it from https://nodejs.org (version 18 or newer)."
  read -p "Press Enter to close." _; exit 1
fi
( sleep 1.5; open "http://localhost:${PORT:-3000}" ) &
node server.js
