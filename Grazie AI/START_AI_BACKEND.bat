@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title GRAZIE AI Backend - Ollama

echo ============================================================
echo GRAZIE AI - Local Ollama setup
echo No paid AI API key or per-message credits are used.
echo ============================================================
echo.

where ollama >nul 2>nul
if errorlevel 1 (
  echo ERROR: Ollama was not found.
  echo 1. Install Ollama from https://ollama.com/download
  echo 2. Finish installation and reopen this launcher.
  pause
  exit /b 1
)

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
  echo ERROR: Python 3.10 or newer was not found.
  echo Install Python from https://www.python.org/downloads/windows/
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env with default Ollama settings.
)
echo.
echo Checking Ollama service...
ollama list
if errorlevel 1 (
  echo WARNING: Ollama may not be running. Start Ollama from the Windows Start menu.
)
echo.
echo Checking Python dependencies...
%PY% -m pip install --prefer-binary -r requirements.txt
if errorlevel 1 (
  echo ERROR: Could not install Python dependencies. Review the error above.
  pause
  exit /b 1
)
echo.
echo If you have not downloaded the model yet, open another terminal and run:
echo    ollama pull llama3.2:1b
echo The 1B model is selected for speed on 8 GB RAM. The first model download requires internet and disk space.
echo.
echo Backend: http://127.0.0.1:8000
echo Health check: http://127.0.0.1:8000/api/health
echo Keep this window open while using GRAZIE AI.
%PY% -m uvicorn ai_backend:app --host 127.0.0.1 --port 8000
echo.
echo Backend stopped. Review any error messages above.
pause
