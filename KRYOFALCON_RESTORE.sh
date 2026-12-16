#!/usr/bin/env bash
# KRYOFALCON — restore a backup into an explicitly named database.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  RESTORE A DATABASE BACKUP"
echo "============================================================"
echo
echo "WARNING: restoring OVERWRITES every table in the target database."
echo

[ -f .env ] || { echo "[ERROR] .env missing - run ./KRYOFALCON_SETUP.sh first."; exit 1; }
[ -d backups ] || { echo "[ERROR] No backups/ folder - run ./KRYOFALCON_BACKUP.sh first."; exit 1; }

echo "Available SQL backups (newest first):"
ls -1t backups/*.sql 2>/dev/null | head -n 20 || true
echo

read -r -p "Backup file path: " FILE
[ -n "$FILE" ] || { echo "Cancelled - no file selected."; exit 1; }
if [ ! -f "$FILE" ] && [ -f "backups/$FILE" ]; then FILE="backups/$FILE"; fi
[ -f "$FILE" ] || { echo "[ERROR] File not found: $FILE"; exit 1; }

read -r -p "Target database [kryofalcon_db]: " TARGET
TARGET="${TARGET:-kryofalcon_db}"

echo
echo "  Backup  : $FILE"
echo "  Target  : $TARGET"
read -r -p "Type RESTORE to proceed: " CONFIRM
[ "$CONFIRM" = "RESTORE" ] || { echo "Cancelled - nothing was restored."; exit 1; }

npm run backup -- --restore "$FILE" --into "$TARGET" --yes \
  || { echo "[ERROR] Restore failed. The target database may be incomplete."; exit 1; }

echo
echo "Restore complete. Verify: ./KRYOFALCON_START.sh, then log in as customer and admin."
echo "Only the $TARGET database was touched."
