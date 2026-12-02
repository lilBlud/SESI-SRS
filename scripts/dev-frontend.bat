@echo off
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5196" ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
cd /d "%~dp0..\frontend" && npm run dev
