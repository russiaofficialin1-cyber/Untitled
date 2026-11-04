@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title KRYOFALCON - Stop
echo ============================================================
echo   KRYOFALCON  -  stop the web server
echo ============================================================
echo.

set "PORT=3000"
set "FOUND="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":%PORT%" ^| findstr "LISTENING"') do (
  if not defined FOUND set "FOUND=%%p"
)

if not defined FOUND (
  echo No process is listening on port %PORT%. The server is already stopped.
  echo If it runs in its own window, simply close that window.
  pause
  exit /b 0
)

echo Process ID !FOUND! is listening on port %PORT%.
set /p CONFIRM=Stop this process? Type YES to continue:
if /i not "!CONFIRM!"=="YES" (
  echo Cancelled - nothing was stopped.
  pause
  exit /b 1
)

taskkill /PID !FOUND! /T /F
if errorlevel 1 (
  echo [ERROR] Could not stop process !FOUND!. Open Task Manager and end it manually.
  pause
  exit /b 1
)

timeout /t 2 >nul
netstat -ano | findstr ":%PORT%" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo [WARN] Port %PORT% is still in use. Another instance may be running.
) else (
  echo Server stopped.
)
echo.
echo Note: MySQL itself was left running - stop it only if no other work needs it.
pause
exit /b 0
