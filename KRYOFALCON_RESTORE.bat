@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Restore
echo ============================================================
echo   KRYOFALCON  -  RESTORE A DATABASE BACKUP
echo ============================================================
echo.
echo WARNING: restoring OVERWRITES every table in the target database.
echo          Take a fresh backup first if the target holds live data.
echo.

if not exist ".env" (
  echo [ERROR] .env not found. Run KRYOFALCON_SETUP.bat first.
  goto :fail
)
if not exist "backups" (
  echo [ERROR] No backups folder. Run KRYOFALCON_BACKUP.bat first.
  goto :fail
)

echo Available backups:
echo.
dir /b /o-d backups\*.sql
echo.

set /p FILE=Backup file name from the list above (or drag the file here):
if "!FILE!"=="" (
  echo Cancelled - no file selected.
  goto :fail
)
set "FILE=!FILE:"=!"
if not exist "!FILE!" (
  if exist "backups\!FILE!" set "FILE=backups\!FILE!"
)
if not exist "!FILE!" (
  echo [ERROR] File not found: !FILE!
  goto :fail
)

set /p TARGET=Target database name [kryofalcon_db]:
if "!TARGET!"=="" set "TARGET=kryofalcon_db"

echo.
echo   Backup file : !FILE!
echo   Restore into: !TARGET!
echo.
set /p CONFIRM=Type RESTORE to proceed:
if /i not "!CONFIRM!"=="RESTORE" (
  echo Cancelled - nothing was restored.
  goto :fail
)

echo.
call npm run backup -- --restore "!FILE!" --into !TARGET! --yes
if errorlevel 1 (
  echo [ERROR] Restore failed. The target database may be incomplete.
  echo         Re-run the restore, or restore into a scratch database to test first.
  goto :fail
)

echo.
echo Restore finished. Verify the application:
echo   1. KRYOFALCON_START.bat
echo   2. Log in as a customer and as an administrator
echo   3. Open a recent order
echo Only the "!TARGET!" database was touched; no other database was modified.
pause
exit /b 0

:fail
pause
exit /b 1
