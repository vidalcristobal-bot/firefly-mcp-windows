@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0INSTALAR-WINDOWS.ps1" -Prepare both
if errorlevel 1 (
  echo Preparacion incompleta. Consulte README.md. No se cambio la politica de PowerShell.
  pause
  exit /b 1
)
echo Preparados API y WEB desactivados. Chromium requiere el paso manual del README.
pause
