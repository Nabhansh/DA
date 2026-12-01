"""Application configuration; all paths default to the local backend data folder."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("VSS_DATA_DIR", str(BASE_DIR / "data"))).expanduser().resolve()
DOWNLOAD_DIR = Path(os.getenv("DOWNLOAD_DIR", str(DATA_DIR / "downloads"))).expanduser().resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)


class Settings:
    app_name = "Video Search Studio"
    download_dir = str(DOWNLOAD_DIR)
    whisper_model = os.getenv("WHISPER_MODEL", "base")
    default_device = os.getenv("WHISPER_DEVICE", "auto")
    max_video_duration_seconds = int(os.getenv("MAX_VIDEO_DURATION_SECONDS", "0"))
    semantic_search_enabled = os.getenv("SEMANTIC_SEARCH_ENABLED", "true").lower() in {"1", "true", "yes"}


settings = Settings()
