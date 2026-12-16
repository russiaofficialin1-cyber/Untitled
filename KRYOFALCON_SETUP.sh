#!/usr/bin/env bash
# KRYOFALCON — first-time setup. Operates only inside this project folder.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  first-time setup"
echo "============================================================"
echo

command -v node >/dev/null 2>&1 || { echo "[ERROR] Node.js 20+ is required (https://nodejs.org)."; exit 1; }
command -v npm  >/dev/null 2>&1 || { echo "[ERROR] npm not found on PATH."; exit 1; }
echo "[1/4] Node.js $(node -v) detected"

if [ ! -f .env ]; then
  if [ ! -f .env.example ]; then echo "[ERROR] .env.example missing - incomplete checkout."; exit 1; fi
  cp .env.example .env
  echo "[2/4] Created .env from .env.example"
  echo "      Edit .env (DB_*, SESSION_SECRET, APP_URL, SMTP_*) then run this script again."
  exit 1
fi
echo "[2/4] .env found"

echo "[3/4] Installing dependencies from the lockfile ..."
npm ci --include=dev || { echo "[ERROR] Dependency installation failed."; exit 1; }

echo
echo "[4/4] Checking the database connection ..."
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database connection OK');await db.getPool().end()}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1)})" \
  || { echo "[ERROR] Cannot reach MySQL with the credentials in .env."; exit 1; }

echo "      Creating schema, migrations and seed data ..."
npm run db:setup || { echo "[ERROR] Database setup failed. No other database was modified."; exit 1; }

echo
echo "============================================================"
echo " Setup complete."
echo "   Start        : ./KRYOFALCON_START.sh"
echo "   Tests        : ./KRYOFALCON_TEST.sh"
echo "   Backup       : ./KRYOFALCON_BACKUP.sh"
echo "   Admin login  : /admin/login  (node scripts/set-admin-password.js)"
echo "============================================================"
