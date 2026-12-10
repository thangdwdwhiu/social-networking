@echo off
setlocal
cd /d "%~dp0"
title Social Network - Chay Local

echo ============================================================
echo   SOCIAL NETWORKING - CHAY TAI MAY (LOCAL)
echo   Sau khi xong, mo: http://127.0.0.1:8088
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy_local.ps1" %*
set EXITCODE=%ERRORLEVEL%

echo.
if not "%EXITCODE%"=="0" (
    echo [X] Chay that bai. Xem log trong thu muc .deploy\logs
)
echo.
echo Nhan phim bat ky de dong cua so nay...
pause >nul
endlocal
