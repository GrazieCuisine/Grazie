@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title GRAZIE Website

REM Use the default/latest Python runtime; do not pin an older minor version.
set "PY="
where python >nul 2>nul
if not errorlevel 1 (
  python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
  if not errorlevel 1 set "PY=python"
)
if not defined PY (
  where py >nul 2>nul
  if not errorlevel 1 (
    py -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
    if not errorlevel 1 set "PY=py"
  )
)
if not defined PY (
  echo ERROR: Python 3.10 or newer was not found or could not be started.
  echo Install or repair Python from https://www.python.org/downloads/windows/
  echo Then reopen this file. Diagnostics: where python, python --version, py --version
  pause
  exit /b 1
)
echo Using interpreter command: %PY%
%PY% -c "import sys; print('Python selected:', sys.version); print('Executable:', sys.executable)"
start "" "http://127.0.0.1:8080/account.html"
%PY% -m http.server 8080
echo Website server stopped.
pause
