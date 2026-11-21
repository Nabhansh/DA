#!/bin/bash
set -e

echo "=== Video Search Studio Installer ==="

# Check dependencies
command -v python3 >/dev/null 2>&1 || { echo "Python 3.10+ required"; exit 1; }
command -v ffmpeg >/dev/null 2>&1 || { echo "FFmpeg required: sudo apt install ffmpeg"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Node.js 18+ required"; exit 1; }

# Backend
echo "Setting up Python backend..."
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

# Init database
cd backend
python migrations/init_db.py
cd ..

# Frontend
echo "Setting up frontend..."
cd frontend
npm install
npm run build
cd ..

echo ""
echo "Installation complete!"
echo ""
echo "To start the application:"
echo "  Backend:  source .venv/bin/activate && uvicorn backend.main:app --reload --port 8000"
echo "  Frontend: cd frontend && npm run dev"