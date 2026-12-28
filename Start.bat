@echo off
cd /d "%~dp0"
node -e "if(!(Number(process.versions.node.split('.')[0]) >= 22)) process.exit(1)" 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or newer from https://nodejs.org/ then run this again.
  pause
  exit /b 1
)
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3000"
node local.js
pause
