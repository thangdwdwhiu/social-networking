@echo off
setlocal
cd /d "%~dp0"
title Social Network - Deploy Internet (Cloudflare)

echo ============================================================
echo   SOCIAL NETWORKING - DEPLOY LEN INTERNET
echo   Script se build, chay FE + BE va mo Cloudflare Tunnel.
echo   Lan dau co the mat vai phut.
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" %*
set EXITCODE=%ERRORLEVEL%

echo.
if not "%EXITCODE%"=="0" (
    echo [X] Deploy that bai. Xem log trong thu muc .deploy\logs
) else (
    echo [OK] Deploy xong. Link da duoc mo tren trinh duyet.
)
echo.
echo Nhan phim bat ky de dong cua so nay...
pause >nul
endlocal
