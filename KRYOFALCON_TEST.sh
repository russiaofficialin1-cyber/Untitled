#!/usr/bin/env bash
# KRYOFALCON — run the automated suite against the test database only.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  automated test suite (test database only)"
echo "============================================================"
echo

[ -d node_modules ] || { echo "[ERROR] Dependencies missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }
[ -f .env ] || { echo "[ERROR] .env missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }

node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('Database OK');await db.getPool().end()}).catch(e=>{console.error('DATABASE ERROR: '+e.message);process.exit(1)})" \
  || { echo "[ERROR] MySQL is not reachable - start it and retry."; exit 1; }

mkdir -p logs
echo
echo "Running the suite ..."
echo
set +e
npm test 2>&1 | tee logs/test-full.log
CODE=${PIPESTATUS[0]}
set -e

echo
if [ "$CODE" -ne 0 ]; then
  echo "[FAIL] One or more tests failed. Full log: logs/test-full.log"
  exit 1
fi
echo "[PASS] All tests passed. Regenerate documents with: npm run docs:pdf"
