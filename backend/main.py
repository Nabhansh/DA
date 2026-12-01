"""FastAPI application entry point. Run from the backend directory as `main:app`."""
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from migrations.init_db import run_migrations
from routers import export, search, settings, transcription, videos

run_migrations()

app = FastAPI(
    title="Video Search Studio API",
    version="2.0.0",
    description="Local-first YouTube transcription, transcript editing and hybrid search.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(videos.router, prefix="/api/videos", tags=["videos"])
app.include_router(transcription.router, prefix="/api/transcription", tags=["transcription"])
app.include_router(search.router, prefix="/api/search", tags=["search"])
app.include_router(export.router, prefix="/api/export", tags=["export"])
app.include_router(settings.router, prefix="/api/settings", tags=["settings"])


@app.get("/api/health")
def health():
    return {"status": "ok"}


# In development, Vite serves the UI on port 5173. After `npm run build`,
# the same backend can serve the production bundle without a second process.
FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
else:
    @app.get("/")
    def root():
        return {"name": "Video Search Studio API", "status": "ok", "docs": "/docs"}
