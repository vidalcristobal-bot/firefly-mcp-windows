@echo off
setlocal
cd /d "%~dp0"
node scripts\configure.mjs --client all --root "%~dp0." --output config\generated
if errorlevel 1 (
  echo Revise Node y use otra carpeta de salida si ya hay archivos. Consulte README.md.
  pause
  exit /b 1
)
echo Los fragmentos estan en config\generated. No se modifico ningun cliente.
pause
