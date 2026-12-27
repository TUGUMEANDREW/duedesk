@echo off
setlocal
title Install DueDesk
echo.
if not exist "%~dp0files\app\index.html" (
  echo   The installer cannot find its "files" folder.
  echo   Close this window. Right-click the DueDesk zip, choose "Extract All...",
  echo   then open the extracted DueDesk folder and double-click this file again.
  echo.
  pause
  exit /b 1
)
echo   Installing DueDesk for %USERNAME% ...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\windows\install.ps1"
if errorlevel 1 (
  echo.
  echo   The installer could not finish.
  echo   You can still use DueDesk without installing it:
  echo   open the "files\app" folder and double-click index.html.
  echo.
)
echo.
echo   You can close this window.
pause
endlocal
