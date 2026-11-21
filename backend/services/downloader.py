import yt_dlp, re, asyncio, logging
from pathlib import Path
from config import settings

log = logging.getLogger(__name__)

YOUTUBE_REGEX = re.compile(
    r"(?:https?://)?(?:www\.)?"
    r"(?:youtube\.com/watch\?v=|youtu\.be/|youtube\.com/embed/)"
    r"([\w-]{11})"
)


def validate_youtube_url(url: str) -> bool:
    return bool(YOUTUBE_REGEX.match(url.strip()))


def extract_youtube_id(url: str) -> str | None:
    m = YOUTUBE_REGEX.search(url)
    return m.group(1) if m else None


async def extract_video_metadata(url: str) -> dict:
    opts = {"quiet": True, "no_warnings": True, "skip_download": True}
    loop = asyncio.get_event_loop()

    def _extract():
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            return {
                "id": info["id"],
                "title": info.get("title", "Unknown"),
                "channel": info.get("uploader", "Unknown"),
                "thumbnail": info.get("thumbnail", ""),
                "duration": info.get("duration", 0),
            }

    return await loop.run_in_executor(None, _extract)


async def download_audio(
    url: str, output_dir: Path, job_progress_callback=None
) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    video_id = extract_youtube_id(url)
    output_template = str(output_dir / f"{video_id}.%(ext)s")

    def progress_hook(d):
        if d["status"] == "downloading" and job_progress_callback:
            pct = d.get("_percent_str", "0%").strip().replace("%", "")
            try:
                job_progress_callback(
                    float(pct) * 0.3
                )  # download = 30% of total progress
            except ValueError:
                pass

    opts = {
        "format": "bestaudio/best",
        "outtmpl": output_template,
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "wav",
                "preferredquality": "192",
            }
        ],
        "progress_hooks": [progress_hook],
        "quiet": True,
    }

    loop = asyncio.get_event_loop()

    def _download():
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([url])

    await loop.run_in_executor(None, _download)

    wav_path = output_dir / f"{video_id}.wav"
    if not wav_path.exists():
        raise FileNotFoundError(f"Audio download failed: {wav_path}")
    return wav_path
