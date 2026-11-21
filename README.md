# Video Search Studio

Local-first AI-powered YouTube transcription and semantic search.
No API key. No cloud. 100% offline.

## Prerequisites

- Python 3.10+
- Node.js 18+
- FFmpeg  (Linux: `sudo apt install ffmpeg`  |  macOS: `brew install ffmpeg`  |  Windows: https://ffmpeg.org/download.html)
- (Optional) CUDA-capable GPU for faster transcription

## Quick Start

```bash
# 1. Clone
git clone https://github.com/cristianodossantosronaldo56-cmd/aa.git && cd video-search-studio

# 2. Install (Linux/macOS)
bash install.sh

# 3. Start backend
source .venv/bin/activate
uvicorn backend.main:app --reload --port 8000

# 4. Start frontend (new terminal)
cd frontend && npm run dev

# 5. Open http://localhost:5173