@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Job2O is not installed yet. Running the installer first...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" || (pause & exit /b 1)
)
title Job2O
".venv\Scripts\python.exe" -m job2o %*
if errorlevel 1 pause
