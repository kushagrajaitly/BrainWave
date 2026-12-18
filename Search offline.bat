@echo off
cd /d "%~dp0"
set BW_LEXICAL=1
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3000"
node server.js
pause
