@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Start
echo ============================================================
echo   KRYOFALCON  -  start the application
echo ============================================================
echo.

if not exist ".env" (
  echo [ERROR] .env not found. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)
if not exist "node_modules" (
  echo [ERROR] Dependencies are not installed. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)

echo [1/2] Checking the database...
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database OK');await db.getPool().end();}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1);})"
if errorlevel 1 (
  echo [ERROR] MySQL is not reachable. Start the database server and try again.
  goto :fail
)

echo.
echo [2/2] Starting the web server in a new window...
echo       URL       : http://localhost:3000
echo       Admin     : http://localhost:3000/admin/login
echo       Stop with : KRYOFALCON_STOP.bat  (or close the server window)
echo.
start "KRYOFALCON server" cmd /k node server.js
timeout /t 3 >nul
start "" http://localhost:3000
exit /b 0

:fail
pause
exit /b 1
