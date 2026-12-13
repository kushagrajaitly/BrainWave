@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js LTS from https://nodejs.org/ then run this again.
  pause
  exit /b 1
)
node -e "if(!(Number(process.versions.node.split('.')[0]) >= 22)) process.exit(1)"
if errorlevel 1 (
  echo BrainWave requires Node.js 22 or newer.
  pause
  exit /b 1
)
if not exist .env.local (
  copy .env.example .env.local >nul
  echo Paste your Groq key after GROQ_API_KEY=, save and close Notepad.
  start "" /wait notepad.exe "%~dp0.env.local"
)
if not exist node_modules\pdf-parse\package.json (
  echo Installing document processing libraries. Internet is required for the first run.
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Dependency installation failed. Check your internet connection and retry.
    pause
    exit /b 1
  )
)
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3000"
node server.js
pause
