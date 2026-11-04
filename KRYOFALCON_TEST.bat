@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Tests
echo ============================================================
echo   KRYOFALCON  -  automated test suite
echo   Tests run against the dedicated TEST database only.
echo ============================================================
echo.

if not exist "node_modules" (
  echo [ERROR] Dependencies are not installed. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)
if not exist ".env" (
  echo [ERROR] .env not found. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)

echo Checking the database...
node -e "const db=require('./src/db');db.query('SELECT 1').then(async()=>{console.log('Database OK');await db.getPool().end();}).catch(e=>{console.error('DATABASE ERROR: '+e.message);process.exit(1);})"
if errorlevel 1 (
  echo [ERROR] MySQL is not reachable - start it and retry.
  goto :fail
)

echo.
echo Running the suite (this takes about a minute)...
echo.
if not exist "logs" mkdir logs
call npm test > logs\test-full.log 2>&1
set "CODE=%errorlevel%"
type logs\test-full.log | findstr /c:"# tests" /c:"# pass" /c:"# fail" /c:"ℹ tests" /c:"ℹ pass" /c:"ℹ fail"
echo.
echo Full output saved to logs\test-full.log
if not "%CODE%"=="0" (
  echo.
  echo [FAIL] One or more tests failed. Review the log above.
  echo Production data was never touched: the suite uses the test database only.
  pause
  exit /b 1
)
echo [PASS] All tests passed.
echo.
echo Recent documents can be regenerated with: npm run docs:pdf
pause
exit /b 0

:fail
pause
exit /b 1
