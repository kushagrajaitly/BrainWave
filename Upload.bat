@echo off
cd /d "%~dp0"
node -e "if(!(Number(process.versions.node.split('.')[0]) >= 22)) process.exit(1)" 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or newer from https://nodejs.org/ then run this again.
  pause
  exit /b 1
)
if not exist node_modules call npm install --omit=dev
echo Checking the BrainWave Upload folder. Nothing is sent yet.
node sync\upload.js --dry-run
if not exist .env.local (
  echo.
  echo This was only a preview. Supabase is not set up yet.
  pause
  exit /b 0
)
echo.
choice /m "Send these changes to Supabase"
if errorlevel 2 exit /b 0
node sync\upload.js
pause
