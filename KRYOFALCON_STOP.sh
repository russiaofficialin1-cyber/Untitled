#!/usr/bin/env bash
# KRYOFALCON — stop the web server (MySQL is left running).
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  stop the web server"
echo "============================================================"
echo

PID=""
if [ -f logs/server.pid ]; then PID="$(cat logs/server.pid)"; fi

if [ -z "$PID" ] || ! kill -0 "$PID" 2>/dev/null; then
  echo "No running server recorded. Nothing to stop."
  rm -f logs/server.pid
  exit 0
fi

echo "Server process: $PID"
read -r -p "Stop this process? Type YES to continue: " CONFIRM
if [ "$CONFIRM" != "YES" ]; then
  echo "Cancelled - nothing was stopped."
  exit 1
fi

kill "$PID" 2>/dev/null
for _ in 1 2 3 4 5 6 7 8 9 10; do
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.5
done
if kill -0 "$PID" 2>/dev/null; then
  echo "Process did not exit; sending SIGKILL."
  kill -9 "$PID" 2>/dev/null
fi

rm -f logs/server.pid
echo "Server stopped. MySQL was left running for other work."
