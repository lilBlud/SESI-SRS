@echo off
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5195" ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
cd /d "%~dp0..\backend\api" && dotnet watch
