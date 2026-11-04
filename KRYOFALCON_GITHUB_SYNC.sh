#!/usr/bin/env bash
# KRYOFALCON — commit locally. Never pushes, never touches another repository.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  KRYOFALCON  -  commit locally (this script never pushes)"
echo "============================================================"
echo

command -v git >/dev/null 2>&1 || { echo "[ERROR] Git is not installed."; exit 1; }

if [ ! -d .git ]; then
  read -r -p "No Git repository here. Initialise one for KRYOFALCON? Type YES: " INIT
  [ "$INIT" = "YES" ] || { echo "Cancelled."; exit 1; }
  git init && git branch -M main
fi

[ -f .gitignore ] || { echo "[ERROR] .gitignore missing - refusing to commit."; exit 1; }
grep -q '^\.env' .gitignore || { echo "[ERROR] .gitignore does not ignore .env - fix it first."; exit 1; }
if [ -f .env ]; then
  git check-ignore -q .env || { echo "[ERROR] .env is NOT ignored by Git. Refusing to commit secrets."; exit 1; }
  echo "Secrets check: .env is ignored."
fi

echo
echo "Pending changes:"
git status --short
echo

read -r -p "Commit message (blank = timestamped default): " MSG
[ -n "$MSG" ] || MSG="Update KRYOFALCON workspace $(date -u +%Y-%m-%dT%H:%MZ)"

git add -A
git commit -m "$MSG" || { echo "Nothing to commit, or the commit failed."; exit 1; }

echo
git log --oneline -3
echo
echo "To publish to the private repository named KRYOFALCON:"
echo "  git remote add origin git@github.com:<your-account>/KRYOFALCON.git"
echo "  git push -u origin main"
echo
echo "Pushing stays manual. Never commit .env, backups/ or uploads/."
