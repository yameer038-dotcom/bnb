@echo off
rem Double-click to serve SYRIAbnb to phones on the same Wi-Fi (see mobile/README.md).
cd /d "%~dp0.."
set PY=python
if exist "backend\.venv\Scripts\python.exe" set PY=backend\.venv\Scripts\python.exe
if exist "..\bnb\backend\.venv\Scripts\python.exe" set PY=..\bnb\backend\.venv\Scripts\python.exe
"%PY%" tools\lan_server.py %*
pause
