@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Backup
echo ============================================================
echo   KRYOFALCON  -  database + application backup
echo ============================================================
echo.

if not exist ".env" (
  echo [ERROR] .env not found. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)

echo [1/2] Checking the database connection...
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database OK');await db.getPool().end();}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1);})"
if errorlevel 1 (
  echo [ERROR] Cannot back up: MySQL is not reachable.
  goto :fail
)

echo.
echo [2/2] Writing a verified dump plus a source archive (excludes .env)...
call npm run backup -- --app
if errorlevel 1 (
  echo [ERROR] Backup failed. The failure was recorded in backup_logs when possible.
  goto :fail
)

echo.
echo Recent backups:
call npm run backup -- --list
echo.
echo Backups are stored in the backups\ folder. Copy them off this machine and
echo never place them inside a public web directory.
pause
exit /b 0

:fail
pause
exit /b 1
