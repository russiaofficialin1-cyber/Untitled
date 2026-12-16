#!/usr/bin/env bash
# KRYOFALCON — start the web server.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  start the application"
echo "============================================================"
echo

[ -f .env ] || { echo "[ERROR] .env missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }
[ -d node_modules ] || { echo "[ERROR] Dependencies missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }

if [ -f logs/server.pid ] && kill -0 "$(cat logs/server.pid)" 2>/dev/null; then
  echo "A server is already running (pid $(cat logs/server.pid)). Use ./KRYOFALCON_STOP.sh first."
  exit 1
fi

echo "[1/2] Checking the database ..."
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database OK');await db.getPool().end()}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1)})" \
  || { echo "[ERROR] MySQL is not reachable."; exit 1; }

mkdir -p logs
echo
echo "[2/2] Starting the server in the background ..."
setsid nohup node server.js >> logs/server.log 2>&1 &
POOL_PID=$!
echo "$POOL_PID" > logs/server.pid
sleep 3

if kill -0 "$POOL_PID" 2>/dev/null; then
  echo "      Started (pid $POOL_PID)"
  echo "      URL   : http://localhost:${PORT:-3000}"
  echo "      Admin : http://localhost:${PORT:-3000}/admin/login"
  echo "      Logs  : logs/server.log"
else
  echo "[ERROR] The server exited during start-up. Last log lines:"
  tail -n 20 logs/server.log
  rm -f logs/server.pid
  exit 1
fi
