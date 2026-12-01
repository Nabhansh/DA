"""YouTube URL validation, metadata extraction and audio download via yt-dlp."""
import asyncio
import logging
import re
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import yt_dlp

log = logging.getLogger(__name__)
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
YOUTUBE_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"}


def extract_youtube_id(url: str) -> str | None:
    if not isinstance(url, str) or not url.strip():
        return None
    candidate = url.strip()
    if "://" not in candidate:
        candidate = "https://" + candidate
    try:
        parsed = urlparse(candidate)
    except ValueError:
        return None
    if parsed.scheme not in {"http", "https"}:
        return None
    if (parsed.hostname or "").lower() not in YOUTUBE_HOSTS:
        return None

    video_id = None
    if parsed.hostname and parsed.hostname.lower().endswith("youtu.be"):
        path_parts = [part for part in parsed.path.split("/") if part]
        video_id = path_parts[0] if len(path_parts) == 1 else None
    elif parsed.path == "/watch":
        video_id = parse_qs(parsed.query).get("v", [None])[0]
    else:
        parts = [part for part in parsed.path.split("/") if part]
        if len(parts) >= 2 and parts[0] in {"embed", "shorts", "live", "v"}:
            video_id = parts[1]
    return video_id if video_id and VIDEO_ID_RE.fullmatch(video_id) else None


def validate_youtube_url(url: str) -> bool:
    return extract_youtube_id(url) is not None


async def extract_video_metadata(url: str) -> dict:
    if not validate_youtube_url(url):
        raise ValueError("Invalid YouTube URL")

    def _extract() -> dict:
        options = {
            "quiet": True,
            "no_warnings": True,
            "skip_download": True,
            "noplaylist": True,
            "socket_timeout": 25,
            "extractor_retries": 2,
        }
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=False)
        return {
            "id": info.get("id") or extract_youtube_id(url),
            "title": info.get("title") or "Untitled video",
            "channel": info.get("channel") or info.get("uploader") or "Unknown channel",
            "thumbnail": info.get("thumbnail") or "",
            "duration": int(info.get("duration") or 0),
        }

    return await asyncio.to_thread(_extract)


async def download_audio(url: str, output_dir: Path, job_progress_callback=None) -> Path:
    video_id = extract_youtube_id(url)
    if not video_id:
        raise ValueError("Invalid YouTube URL")
    output_dir = Path(output_dir).expanduser().resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    output_template = str(output_dir / f"{video_id}.%(ext)s")

    def progress_hook(data: dict) -> None:
        if not job_progress_callback:
            return
        if data.get("status") == "downloading":
            total = data.get("total_bytes") or data.get("total_bytes_estimate")
            downloaded = data.get("downloaded_bytes", 0)
            if total:
                job_progress_callback(min(0.28, max(0.0, downloaded / total * 0.28)))
        elif data.get("status") == "finished":
            job_progress_callback(0.30)

    def _download() -> Path:
        options = {
            "format": "bestaudio/best",
            "outtmpl": output_template,
            "noplaylist": True,
            "quiet": True,
            "no_warnings": True,
            "retries": 3,
            "fragment_retries": 3,
            "socket_timeout": 25,
            "progress_hooks": [progress_hook],
            "postprocessors": [
                {"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}
            ],
        }
        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.download([url])
        expected = output_dir / f"{video_id}.mp3"
        if expected.exists():
            return expected
        # yt-dlp may choose another extension when FFmpeg post-processing is unavailable.
        candidates = [p for p in output_dir.glob(f"{video_id}.*") if p.is_file()]
        if candidates:
            return max(candidates, key=lambda p: p.stat().st_size)
        raise FileNotFoundError(f"Audio download produced no file for YouTube ID {video_id}")

    return await asyncio.to_thread(_download)
