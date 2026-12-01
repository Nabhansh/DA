@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul || (echo Python launcher is required.& exit /b 1)
where node >nul 2>nul || (echo Node.js 18+ is required.& exit /b 1)
where ffmpeg >nul 2>nul || (echo FFmpeg is required. Install FFmpeg and add it to PATH.& exit /b 1)
if not exist .venv py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip setuptools wheel
.venv\Scripts\python.exe -m pip install -r requirements.txt
call npm --prefix frontend install
if errorlevel 1 exit /b 1
call npm --prefix frontend run build
if errorlevel 1 exit /b 1
echo.
echo Installation complete.
echo Backend: cd backend ^&^& ..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload
echo Frontend: cd frontend ^&^& npm run dev
echo URL: http://127.0.0.1:5173
endlocal
