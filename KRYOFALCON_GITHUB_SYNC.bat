@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - GitHub sync
echo ============================================================
echo   KRYOFALCON  -  commit changes to the local repository
echo   This script NEVER pushes. It prints the push command instead.
echo ============================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git is not installed or not on PATH.
  goto :fail
)

if not exist ".git" (
  echo No Git repository found here.
  set /p INIT=Initialise a new repository for KRYOFALCON? Type YES to continue:
  if /i not "!INIT!"=="YES" (
    echo Cancelled.
    goto :fail
  )
  git init
  git branch -M main
)

echo Making sure secrets stay out of Git...
if exist ".gitignore" (
  findstr /c:".env" .gitignore >nul || echo [WARN] .gitignore does not mention .env - add it before committing.
) else (
  echo [ERROR] .gitignore is missing. Refusing to commit without it.
  goto :fail
)
if exist ".env" (
  git check-ignore -q .env
  if errorlevel 1 (
    echo [ERROR] .env is NOT ignored by Git. Fix .gitignore before committing secrets.
    goto :fail
  )
  echo       .env is correctly ignored.
)

echo.
echo Changes that would be committed:
git status --short
echo.

set /p MSG=Commit message (blank for a timestamped default):
if "!MSG!"=="" set "MSG=Update KRYOFALCON workspace"

git add -A
git commit -m "!MSG!"
if errorlevel 1 (
  echo.
  echo Nothing to commit, or the commit failed. Working tree state is unchanged.
  goto :fail
)

echo.
echo Committed locally.
git log --oneline -3
echo.
echo To publish (private repository named KRYOFALCON):
echo   git remote add origin git@github.com:^<your-account^>/KRYOFALCON.git
echo   git push -u origin main
echo.
echo Pushing is deliberately manual. Never commit .env, backups or uploads.
pause
exit /b 0

:fail
pause
exit /b 1
