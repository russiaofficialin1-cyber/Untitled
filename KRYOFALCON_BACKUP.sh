#!/usr/bin/env bash
# KRYOFALCON — verified database dump plus source archive.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  database + application backup"
echo "============================================================"
echo

[ -f .env ] || { echo "[ERROR] .env missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }

echo "[1/2] Checking the database ..."
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database OK');await db.getPool().end()}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1)})" \
  || { echo "[ERROR] Cannot back up: MySQL is not reachable."; exit 1; }

echo
echo "[2/2] Writing a verified dump and a source archive (excludes .env) ..."
npm run backup -- --app || { echo "[ERROR] Backup failed (recorded in backup_logs where possible)."; exit 1; }

echo
echo "Recent backups:"
npm run backup -- --list
echo
echo "Store a copy off this machine. Never serve the backups/ folder publicly."
