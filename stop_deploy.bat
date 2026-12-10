@echo off
setlocal
cd /d "%~dp0"
title Social Network - Tat Deploy

echo ============================================================
echo   SOCIAL NETWORKING - TAT DEPLOY
echo   Se tat backend, frontend, proxy va Cloudflare Tunnel.
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop_deploy.ps1" %*
set EXITCODE=%ERRORLEVEL%

echo.
if not "%EXITCODE%"=="0" (
    echo [X] Co loi khi tat. Xem log trong thu muc .deploy\logs
)
echo Nhan phim bat ky de dong cua so nay...
pause >nul
endlocal
