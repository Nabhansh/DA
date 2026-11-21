@echo off
echo === Video Search Studio Installer ===

python --version >nul 2>&1 || (echo Python 3.10+ required && exit /b 1)
ffmpeg -version >nul 2>&1 || (echo FFmpeg required - add to PATH && exit /b 1)
node --version >nul 2>&1 || (echo Node.js 18+ required && exit /b 1)

echo Setting up Python backend...
python -m venv .venv
call .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt

cd backend
python migrations\init_db.py
cd ..

echo Setting up frontend...
cd frontend
npm install
npm run build
cd ..

echo.
echo Installation complete!
echo.
echo To start:
echo   Backend:  .venv\Scripts\activate ^&^& uvicorn backend.main:app --reload --port 8000
echo   Frontend: cd frontend ^&^& npm run dev