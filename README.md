# Video Search Studio

Video Search Studio is a local-first YouTube transcription and transcript search application. It uses `yt-dlp` to retrieve audio, FFmpeg to normalize and chunk long recordings, Faster-Whisper/CTranslate2 for local speech recognition, SQLite for storage and keyword search, and FastEmbed for optional semantic search.

## Features

- Paste a YouTube URL and retrieve video metadata.
- Download audio locally and split long videos into 10-minute chunks.
- Transcribe with Faster-Whisper (`tiny`, `base`, `small`, `medium`, `large-v3`).
- Automatically detect language and preserve global timestamps across chunks.
- Track transcription progress, cancel jobs, and retry failed jobs.
- Browse a local video library and edit transcript segments.
- Search transcript passages using SQLite FTS5 and local semantic embeddings, with keyword fallback if FTS5 or embeddings are unavailable.
- Export transcripts to TXT or CSV.
- Configure the default model, compute device, and download directory.

## Requirements

- Python 3.12 recommended (3.11 or 3.13 may also work depending on available wheels).
- Node.js 18+ and npm.
- FFmpeg and FFprobe.
- Internet access for YouTube downloads and first-time model downloads.

PyTorch is deliberately not installed. Faster-Whisper uses CTranslate2 directly for CPU/CUDA inference.

## Fedora setup

```bash
sudo dnf install -y python3.12 python3.12-devel ffmpeg-free
```

If your Fedora installation uses the full FFmpeg package from RPM Fusion, that works too. Confirm both commands are available:

```bash
ffmpeg -version
ffprobe -version
```

From the repository root:

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install --upgrade pip setuptools wheel
.venv/bin/python -m pip install -r requirements.txt
npm --prefix frontend install
npm --prefix frontend run build
```

Or run `./install.sh` to perform the setup and build checks.

## Run the application

Use two terminals. The backend must be launched from the `backend` directory because its modules use local absolute imports.

**Terminal 1: backend**

```bash
cd ~/Music/DA-main/backend
../.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload
```

**Terminal 2: frontend**

```bash
cd ~/Music/DA-main/frontend
npm run dev
```

Open <http://127.0.0.1:5173>. API documentation is at <http://127.0.0.1:8001/docs> and the health endpoint is <http://127.0.0.1:8001/api/health>.

For a single-process production preview, build the frontend with `npm --prefix frontend run build`, then start the backend; FastAPI will serve `frontend/dist` at `/` automatically when that folder exists.

## Production deployment

The production frontend and API are deployed separately. No deployment is triggered by this repository change.

### Cloudflare Pages frontend

Connect the repository to Cloudflare Pages and use:

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm ci && npm run build` |
| Build output directory | `dist` |

Set the Pages build-time variable `VITE_API_URL` to the complete backend API base URL, for example `https://api.example.com/api` (do not add a trailing slash). Vite embeds this value into the static bundle at build time; changing it requires a new Pages build. The frontend defaults to the local API URL only when this variable is not set.

### Railway or Render backend

Deploy from the repository root with the existing root `Dockerfile` and root build context. The image includes FFmpeg, the API, and a frontend bundle; when running the frontend separately on Pages, set `VITE_API_URL` in the Pages project as above. The Dockerfile also accepts a `VITE_API_URL` build argument for deployments that serve the bundled frontend from the backend container.

Attach a persistent platform volume/disk at **`/app/data`**. Configure these service environment variables:

| Variable | Value | Purpose |
| --- | --- | --- |
| `VSS_DATA_DIR` | `/app/data` | SQLite database and application data |
| `DOWNLOAD_DIR` | `/app/data/downloads` | Downloaded audio |
| `HF_HOME` | `/app/data/huggingface` | Downloaded speech and embedding models |
| `CORS_ORIGINS` | `https://<your-pages-domain>` | Comma-separated exact browser origins allowed to call the API |

Use the platform-provided `PORT` when available; the container defaults to port `8001` for local/self-hosted use. Configure the service health check as `/api/health`. Keep the SQLite database (`/app/data/video_search.db`), its FTS5 indexes, and SQLite WAL files on this persistent filesystem. Do not put SQLite on Cloudflare R2 or ephemeral container storage; use object storage only for suitable backups or exported files.

When `CORS_ORIGINS` is unset, the API allows the local Vite origins `http://localhost:5173` and `http://127.0.0.1:5173`. In production, set it to the exact Pages/custom-domain origins (comma-separated, without paths or trailing slashes); this replaces the development defaults. Wildcard origins are rejected because the API uses credentialed CORS.

### Private access is required

The application does not implement user authentication. **Do not expose the Pages site or API publicly until both are protected.** A supported deployment approach is Cloudflare Zero Trust Access on both hostnames, with an identity-provider allow-list (or equivalent organization policy). If the frontend and API use different subdomains, configure Access to share its authorization cookie across the parent domain where supported; the frontend API client sends credentials, and the backend allows credentials only for the explicit `CORS_ORIGINS`. Verify a real signed-in browser request and preflight against the deployed hostnames. If the platform/Access arrangement cannot securely authenticate cross-origin API requests, keep the service private behind an authenticated same-origin proxy or implement application-level authentication before public access. CORS is not an authentication mechanism.

Do not store secrets in `VITE_*` variables: they are public in the built frontend. Never place API credentials or service tokens in the browser bundle.

## Local storage

By default, the SQLite database is stored at `backend/data/video_search.db`, and downloaded audio is stored under `backend/data/downloads/`. Set `VSS_DATA_DIR` to move the database/data directory, or `DOWNLOAD_DIR` to change the audio directory before starting the backend.

The frontend API URL defaults to `http://127.0.0.1:8001/api`. To override it, create `frontend/.env` with:

```env
VITE_API_URL=http://127.0.0.1:8001/api
```

## Tests

```bash
cd backend
../.venv/bin/python -m pytest -q
```

The tests do not download real YouTube videos or speech-recognition models. Those end-to-end workflows require a network connection and a real test URL.

## Notes and limitations

- YouTube downloads depend on YouTube availability, `yt-dlp` compatibility, regional restrictions, and the video's access settings.
- The first Whisper model and FastEmbed model download requires internet access. Processing after model downloads is local.
- CUDA transcription requires a compatible NVIDIA driver and a CTranslate2 build that can access CUDA libraries. CPU is the safe fallback.
- Search falls back to SQLite `LIKE` keyword matching if FTS5 is unavailable. Semantic search uses locally downloaded FastEmbed model files and degrades to keyword-only search if embedding generation fails.
- This application is designed for personal/local use. Respect copyright and the terms applicable to each video.
