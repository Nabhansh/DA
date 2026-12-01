#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  echo "FFmpeg and FFprobe are required."
  echo "Fedora: sudo dnf install -y ffmpeg-free"
  echo "Ubuntu/Debian: sudo apt install -y ffmpeg"
  exit 1
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js 18+ and npm are required."
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 18 )); then
  echo "Node.js 18+ is required; found $(node --version)."
  exit 1
fi

PYTHON_BIN=""
for candidate in python3.12 python3.13 python3.11; do
  if command -v "$candidate" >/dev/null 2>&1; then PYTHON_BIN="$candidate"; break; fi
done
if [[ -z "$PYTHON_BIN" ]]; then
  echo "Python 3.11, 3.12 or 3.13 is required. Python 3.15 is not currently recommended for the ML wheels."
  exit 1
fi

RECREATE_VENV=0
if [[ ! -x .venv/bin/python ]]; then
  RECREATE_VENV=1
else
  VENV_MINOR="$(.venv/bin/python -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
  case "$VENV_MINOR" in
    3.11|3.12|3.13) ;;
    *) echo "Recreating unsupported virtual environment Python $VENV_MINOR"; RECREATE_VENV=1 ;;
  esac
fi
if [[ "$RECREATE_VENV" == "1" ]]; then
  rm -rf .venv
  "$PYTHON_BIN" -m venv .venv
fi
.venv/bin/python -m pip install --upgrade pip setuptools wheel
.venv/bin/python -m pip install -r requirements.txt

npm --prefix frontend install
npm --prefix frontend run build

cat <<'EOF'

Installation complete.
Run the backend in Terminal 1:
  cd backend
  ../.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload

Run the frontend in Terminal 2:
  cd frontend
  npm run dev

Open http://127.0.0.1:5173
EOF
