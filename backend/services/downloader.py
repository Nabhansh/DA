"""YouTube URL validation, metadata extraction and audio download via yt-dlp."""

import asyncio
import os
import re
import shutil
from collections.abc import Callable
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import yt_dlp
from config import get_logger, settings

log = get_logger(__name__)

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
}


def _youtube_cookie_options() -> dict[str, str]:
    """Load optional YouTube cookies from a secure Netscape-format cookie file."""
    cookie_file = os.getenv("YTDLP_COOKIES_FILE", "").strip()

    if not cookie_file:
        return {}

    path = Path(cookie_file).expanduser()

    if not path.is_file():
        raise RuntimeError(
            "YTDLP_COOKIES_FILE is configured but the file "
            f"does not exist: {path}"
        )

    # Verify actual read access instead of using Path.is_readable(),
    # which is unavailable in Python 3.12.
    try:
        with path.open("rb"):
            pass
    except OSError as exc:
        raise RuntimeError(
            "YTDLP_COOKIES_FILE is configured but the file "
            f"cannot be read: {path}"
        ) from exc

    return {"cookiefile": str(path.resolve())}


def extract_youtube_id(url: str) -> str | None:
    """Extract and validate an 11-character YouTube video ID."""
    if not isinstance(url, str) or not url.strip():
        return None

    candidate = url.strip()

    if "://" not in candidate:
        candidate = f"https://{candidate}"

    try:
        parsed = urlparse(candidate)
    except ValueError:
        return None

    if parsed.scheme not in {"http", "https"}:
        return None

    hostname = (parsed.hostname or "").lower()

    if hostname not in YOUTUBE_HOSTS:
        return None

    video_id = None

    if hostname in {"youtu.be", "www.youtu.be"}:
        path_parts = [part for part in parsed.path.split("/") if part]
        video_id = path_parts[0] if len(path_parts) == 1 else None

    elif parsed.path == "/watch":
        video_id = parse_qs(parsed.query).get("v", [None])[0]

    else:
        parts = [part for part in parsed.path.split("/") if part]

        if len(parts) >= 2 and parts[0] in {
            "embed",
            "shorts",
            "live",
            "v",
        }:
            video_id = parts[1]

    if video_id and VIDEO_ID_RE.fullmatch(video_id):
        return video_id

    return None


def validate_youtube_url(url: str) -> bool:
    """Return whether the URL points to a supported YouTube video."""
    return extract_youtube_id(url) is not None


def check_disk_space(
    path: Path,
    min_gb: float | None = None,
) -> tuple[bool, float]:
    """Check if there is sufficient disk space at the given path.

    Args:
        path: Existing directory to check.
        min_gb: Minimum required free space in GB. Defaults to
            settings.min_disk_space_gb.

    Returns:
        Tuple containing (has_space, free_gb).
    """
    min_required = (
        min_gb if min_gb is not None else settings.min_disk_space_gb
    )

    try:
        usage = shutil.disk_usage(path)
        free_gb = usage.free / (1024**3)

        return free_gb >= min_required, free_gb

    except OSError as exc:
        log.warning(
            "Could not check disk space",
            path=str(path),
            error=str(exc),
        )
        # Preserve existing behavior when the disk check is unavailable.
        return True, 0.0


async def extract_video_metadata(
    url: str,
) -> dict[str, str | int | None]:
    """Extract YouTube video metadata without downloading the video."""
    if not validate_youtube_url(url):
        raise ValueError("Invalid YouTube URL")

    def _extract() -> dict[str, str | int | None]:
        options = {
            "quiet": True,
            "no_warnings": True,
            "skip_download": True,
            "noplaylist": True,
            "socket_timeout": 25,
            "extractor_retries": 2,
        }

        # Apply cookies when configured on the hosting environment.
        options.update(_youtube_cookie_options())

        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(url, download=False)

        if not isinstance(info, dict):
            raise RuntimeError(
                "yt-dlp did not return valid video metadata."
            )

        return {
            "id": info.get("id") or extract_youtube_id(url),
            "title": info.get("title") or "Untitled video",
            "channel": (
                info.get("channel")
                or info.get("uploader")
                or "Unknown channel"
            ),
            "thumbnail": info.get("thumbnail") or "",
            "duration": int(info.get("duration") or 0),
        }

    return await asyncio.to_thread(_extract)


async def download_audio(
    url: str,
    output_dir: Path,
    job_progress_callback: Callable[[float], None] | None = None,
    max_file_size_bytes: int | None = None,
) -> Path:
    """Download YouTube audio with size and disk-space validation.

    Args:
        url: YouTube video URL.
        output_dir: Directory to save the audio file.
        job_progress_callback: Optional callback for download progress (0.0-1.0).
        max_file_size_bytes: Maximum allowed file size. Defaults to
            settings.max_audio_file_size_bytes.

    Returns:
        Path to the downloaded audio file.

    Raises:
        ValueError: If the URL is invalid or the file-size limit is invalid.
        RuntimeError: If downloading fails or disk space is insufficient.
        FileNotFoundError: If yt-dlp produces no usable audio file.
    """
    video_id = extract_youtube_id(url)

    if not video_id:
        raise ValueError("Invalid YouTube URL")

    max_size = (
        max_file_size_bytes
        if max_file_size_bytes is not None
        else settings.max_audio_file_size_bytes
    )

    if max_size <= 0:
        raise ValueError("Maximum audio file size must be greater than zero.")

    output_dir = Path(output_dir).expanduser().resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    # Check available disk space after ensuring the directory exists.
    has_space, free_gb = check_disk_space(output_dir)

    if not has_space:
        raise RuntimeError(
            f"Insufficient disk space: {free_gb:.2f} GB free, "
            f"minimum {settings.min_disk_space_gb} GB required"
        )

    output_template = str(output_dir / f"{video_id}.%(ext)s")

    def progress_hook(
        data: dict[str, str | int | float | None | bool],
    ) -> None:
        """Report download progress and enforce the estimated file-size limit."""
        if data.get("status") == "downloading":
            total = (
                data.get("total_bytes")
                or data.get("total_bytes_estimate")
            )
            downloaded = data.get("downloaded_bytes", 0)

            # Enforce the estimated size limit even without a progress callback.
            if (
                isinstance(total, int | float)
                and not isinstance(total, bool)
                and total > max_size
            ):
                raise RuntimeError(
                    "Download would exceed maximum file size "
                    f"({max_size / (1024**3):.1f} GB limit)"
                )

            if (
                job_progress_callback
                and isinstance(total, int | float)
                and not isinstance(total, bool)
                and total > 0
                and isinstance(downloaded, int | float)
                and not isinstance(downloaded, bool)
            ):
                progress = min(
                    0.28,
                    max(0.0, downloaded / total * 0.28),
                )
                job_progress_callback(progress)

        elif (
            data.get("status") == "finished"
            and job_progress_callback is not None
        ):
            job_progress_callback(0.30)

    def _validate_downloaded_file(path: Path) -> Path:
        """Validate the final downloaded file and enforce its size limit."""
        if not path.is_file():
            raise FileNotFoundError(
                f"Downloaded audio file does not exist: {path}"
            )

        file_size = path.stat().st_size

        if file_size <= 0:
            path.unlink(missing_ok=True)
            raise RuntimeError(
                f"Downloaded audio file is empty: {path.name}"
            )

        if file_size > max_size:
            path.unlink(missing_ok=True)
            raise RuntimeError(
                "Downloaded file exceeds maximum size "
                f"({file_size / (1024**3):.2f} GB > "
                f"{max_size / (1024**3):.1f} GB)"
            )

        return path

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
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "192",
                }
            ],
        }

        # Use the same cookie configuration for audio extraction.
        options.update(_youtube_cookie_options())

        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.download([url])

        # Prefer the expected MP3 output from FFmpeg post-processing.
        expected = output_dir / f"{video_id}.mp3"

        if expected.is_file():
            return _validate_downloaded_file(expected)

        # If post-processing did not produce an MP3, yt-dlp may have
        # left a usable audio file in its original format.
        candidates = [
            path
            for path in output_dir.glob(f"{video_id}.*")
            if path.is_file()
            and path.suffix.lower() not in {".part", ".ytdl"}
        ]

        if not candidates:
            raise FileNotFoundError(
                f"Audio download produced no usable file "
                f"for YouTube ID {video_id}"
            )

        # Select the largest remaining output file.
        largest = max(candidates, key=lambda path: path.stat().st_size)

        return _validate_downloaded_file(largest)

    return await asyncio.to_thread(_download)
