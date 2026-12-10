@echo off
setlocal
cd /d "%~dp0"
title Social Network - Trang thai

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop_deploy.ps1" -Status
echo.
echo Nhan phim bat ky de dong cua so nay...
pause >nul
endlocal
