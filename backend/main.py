"""FastAPI application entry point. Run from the backend directory as `main:app`."""

from contextlib import asynccontextmanager
from pathlib import Path

from config import configure_logging, get_cors_origins, get_logger, run_migrations
from dotenv import load_dotenv
from errors import register_exception_handlers
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from middleware import BackendTokenMiddleware, LoggingMiddleware, create_rate_limiter
from routers import export, search, settings, transcription, videos
from services.job_manager import graceful_shutdown, recover_interrupted_jobs

# Load local environment variables before application initialization.
load_dotenv(Path(__file__).resolve().parent / ".env")

configure_logging()
run_migrations()

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Application starting up")

    # Recover interrupted jobs from previous run
    recovered = recover_interrupted_jobs()
    if recovered:
        logger.info("Recovered interrupted jobs", count=len(recovered), job_ids=recovered)

    yield

    # Shutdown
    logger.info("Application shutting down")
    await graceful_shutdown("application_shutdown")


app = FastAPI(
    title="Video Search Studio API",
    version="3.0.0-dev",
    description="Local-first YouTube transcription, transcript editing and hybrid search.",
    lifespan=lifespan,
)

# Register exception handlers for RFC 7807 Problem Details
register_exception_handlers(app)

# Starlette wraps middleware in reverse registration order; the last added is outermost.
# Backend authentication; health checks and preflight requests are exempt.
app.add_middleware(BackendTokenMiddleware)

# Register middleware from inner to outer. Rate limiting runs before authentication.
app.add_middleware(
    create_rate_limiter(
        default_requests=100,
        default_window=60,
        endpoint_config={
            "/api/transcription/start": {"requests": 5, "window": 60, "scope": "per_ip"},
            "/api/search": {"requests": 30, "window": 60, "scope": "per_ip"},
            "/api/videos": {"requests": 50, "window": 60, "scope": "per_ip"},
        },
    )
)

# Request/response logging
app.add_middleware(LoggingMiddleware)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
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


@app.get("/api/health/detailed")
def health_detailed():
    """Detailed health check with dependency verification."""
    import shutil

    from config import settings
    from database import check_database_integrity

    checks = {}

    # Database
    try:
        healthy, issues = check_database_integrity()
        checks["database"] = {
            "status": "healthy" if healthy else "unhealthy",
            "issues": issues,
        }
    except Exception as exc:
        checks["database"] = {"status": "unhealthy", "error": str(exc)}

    # FFmpeg
    ffmpeg_available = shutil.which("ffmpeg") is not None
    ffprobe_available = shutil.which("ffprobe") is not None
    checks["ffmpeg"] = {
        "status": "available" if ffmpeg_available and ffprobe_available else "missing",
        "ffmpeg": "available" if ffmpeg_available else "missing",
        "ffprobe": "available" if ffprobe_available else "missing",
    }

    # Disk space
    try:
        import psutil

        disk = psutil.disk_usage(settings.download_dir)
        free_gb = disk.free / (1024**3)
        checks["disk_space"] = {
            "status": "ok" if free_gb > 1 else "low",
            "free_gb": round(free_gb, 2),
        }
    except Exception:
        checks["disk_space"] = {"status": "unknown"}

    # Memory
    try:
        import psutil

        mem = psutil.virtual_memory()
        checks["memory"] = {
            "status": "ok",
            "available_gb": round(mem.available / (1024**3), 2),
            "percent_used": mem.percent,
        }
    except Exception:
        checks["memory"] = {"status": "unknown"}

    # Overall status
    all_healthy = all(
        check.get("status") in ("healthy", "available", "ok") for check in checks.values()
    )

    return {
        "status": "healthy" if all_healthy else "degraded",
        "checks": checks,
    }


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
