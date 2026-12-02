"""Application configuration; all paths default to the local backend data folder."""

import logging
import os
import sys
from pathlib import Path

import structlog

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("VSS_DATA_DIR", str(BASE_DIR / "data"))).expanduser().resolve()
DOWNLOAD_DIR = Path(os.getenv("DOWNLOAD_DIR", str(DATA_DIR / "downloads"))).expanduser().resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)


def get_cors_origins() -> list[str]:
    """Return explicit browser origins, defaulting to the local Vite development server."""
    configured_origins = os.getenv("CORS_ORIGINS")
    if not configured_origins:
        return list(DEFAULT_CORS_ORIGINS)

    origins = [origin.strip() for origin in configured_origins.split(",") if origin.strip()]
    if not origins:
        return list(DEFAULT_CORS_ORIGINS)
    if "*" in origins:
        raise ValueError("CORS_ORIGINS must contain explicit origins, not '*'.")

    return origins


class Settings:
    app_name = "Video Search Studio"
    download_dir = str(DOWNLOAD_DIR)
    whisper_model = os.getenv("WHISPER_MODEL", "base")
    default_device = os.getenv("WHISPER_DEVICE", "auto")
    max_video_duration_seconds = int(os.getenv("MAX_VIDEO_DURATION_SECONDS", "0"))
    semantic_search_enabled = os.getenv("SEMANTIC_SEARCH_ENABLED", "true").lower() in {
        "1",
        "true",
        "yes",
    }
    log_level = os.getenv("LOG_LEVEL", "INFO")
    log_format = os.getenv("LOG_FORMAT", "json")  # json or console

    # Resource management
    max_audio_file_size_bytes = int(
        os.getenv("MAX_AUDIO_FILE_SIZE_BYTES", str(2 * 1024 * 1024 * 1024))
    )  # 2GB default
    min_disk_space_gb = float(os.getenv("MIN_DISK_SPACE_GB", "5.0"))
    max_memory_percent = float(os.getenv("MAX_MEMORY_PERCENT", "85.0"))
    job_timeout_seconds = int(os.getenv("JOB_TIMEOUT_SECONDS", str(6 * 60 * 60)))  # 6 hours default
    max_job_memory_mb = int(os.getenv("MAX_JOB_MEMORY_MB", "4096"))  # 4GB per job


settings = Settings()


def configure_logging() -> None:
    """Configure structured logging with structlog."""
    log_level = getattr(logging, settings.log_level.upper(), logging.INFO)

    shared_processors: list = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.processors.StackInfoRenderer(),
        structlog.dev.set_exc_info,
    ]

    if settings.log_format == "json":
        processors = shared_processors + [
            structlog.processors.dict_tracebacks,
            structlog.processors.JSONRenderer(),
        ]
    else:
        processors = shared_processors + [
            structlog.dev.ConsoleRenderer(colors=True),
        ]

    structlog.configure(
        processors=processors,
        wrapper_class=structlog.make_filtering_bound_logger(log_level),
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )

    # Configure stdlib logging to use structlog
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=log_level,
    )

    # Reduce noise from verbose libraries
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    logging.getLogger("yt_dlp").setLevel(logging.WARNING)
    logging.getLogger("faster_whisper").setLevel(logging.WARNING)


def get_logger(name: str) -> structlog.stdlib.BoundLogger:
    """Get a structlog logger instance."""
    return structlog.get_logger(name)  # type: ignore[no-any-return]


def run_migrations() -> None:
    """Run database migrations using Alembic."""
    from pathlib import Path

    from alembic import command
    from alembic.config import Config
    from database import DATABASE_URL

    alembic_cfg = Config(str(Path(__file__).resolve().parent / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", DATABASE_URL.replace("%", "%%"))
    command.upgrade(alembic_cfg, "head")
