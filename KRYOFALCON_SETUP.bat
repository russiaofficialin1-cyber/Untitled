@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Setup
echo ============================================================
echo   KRYOFALCON  -  first-time setup
echo   This script only touches the KRYOFALCON project folder.
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not on PATH.
  echo         Install Node.js 20 or newer from https://nodejs.org then run this again.
  goto :fail
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found on PATH.
  goto :fail
)

echo [1/4] Node.js detected:
node -v
echo.

if not exist ".env" (
  if not exist ".env.example" (
    echo [ERROR] .env.example is missing - the project checkout is incomplete.
    goto :fail
  )
  copy /y ".env.example" ".env" >nul
  echo [2/4] Created .env from .env.example
  echo.
  echo       Open .env and set DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD,
  echo       SESSION_SECRET, APP_URL and the SMTP settings. Then run this file again.
  goto :fail
)
echo [2/4] .env found.

echo [3/4] Installing dependencies from the lockfile...
call npm ci --include=dev
if errorlevel 1 (
  echo [ERROR] Dependency installation failed. See the output above.
  goto :fail
)

echo.
echo [4/4] Checking the database connection...
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('      Database connection OK');await db.getPool().end();}).catch(e=>{console.error('      DATABASE ERROR: '+e.message);process.exit(1);})"
if errorlevel 1 (
  echo [ERROR] Cannot reach MySQL with the credentials in .env.
  echo         Start MySQL, verify DB_HOST/DB_PORT/DB_USER/DB_PASSWORD, then retry.
  goto :fail
)

echo.
echo       Creating schema, applying migrations and seeding reference data...
call npm run db:setup
if errorlevel 1 (
  echo [ERROR] Database setup failed. No other database was modified.
  goto :fail
)

echo.
echo ============================================================
echo  Setup complete.
echo    Start the application : KRYOFALCON_START.bat
echo    Run the test suite    : KRYOFALCON_TEST.bat
echo    Back up the database  : KRYOFALCON_BACKUP.bat
echo    Admin password        : node scripts/set-admin-password.js
echo    Admin login page      : /admin/login
echo ============================================================
pause
exit /b 0

:fail
echo.
echo Setup stopped. KRYOFALCON is isolated: no other project or database was touched.
pause
exit /b 1
