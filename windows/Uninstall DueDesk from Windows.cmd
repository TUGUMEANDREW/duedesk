@echo off
setlocal
title Uninstall DueDesk
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\windows\uninstall.ps1"
echo.
pause
endlocal
