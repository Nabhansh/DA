"""FFmpeg helpers for probing and splitting long audio into timestamped chunks."""
import json
import logging
import shutil
import subprocess
from pathlib import Path
from typing import List, Tuple

log = logging.getLogger(__name__)
CHUNK_DURATION = 600


def check_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def get_audio_duration(path: Path) -> float:
    if not check_ffmpeg():
        raise RuntimeError("FFmpeg and FFprobe are required. Install ffmpeg-free on Fedora.")
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    payload = json.loads(result.stdout or "{}")
    duration = float(payload.get("format", {}).get("duration") or 0)
    if duration <= 0:
        raise ValueError(f"Could not determine audio duration for {path}")
    return duration


def split_audio_into_chunks(
    audio_path: Path,
    output_dir: Path,
    chunk_duration: int = CHUNK_DURATION,
) -> List[Tuple[Path, float]]:
    """Return (chunk_path, global_start_offset_seconds) pairs."""
    if chunk_duration < 30:
        raise ValueError("chunk_duration must be at least 30 seconds")
    duration = get_audio_duration(Path(audio_path))
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    chunks: List[Tuple[Path, float]] = []

    for index, start in enumerate(range(0, int(duration + 0.999), chunk_duration)):
        chunk_path = output_dir / f"chunk_{index:04d}.wav"
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-ss", str(start), "-i", str(audio_path),
            "-t", str(chunk_duration), "-vn", "-ar", "16000", "-ac", "1",
            "-c:a", "pcm_s16le", str(chunk_path),
        ]
        subprocess.run(command, capture_output=True, text=True, check=True)
        if not chunk_path.exists() or chunk_path.stat().st_size == 0:
            raise RuntimeError(f"FFmpeg did not create audio chunk {chunk_path}")
        chunks.append((chunk_path, float(start)))
        log.info("Created audio chunk %s at offset %.1fs", index, start)
    return chunks


def cleanup_chunks(chunk_paths: List[Path]) -> None:
    for path in chunk_paths:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            log.warning("Could not remove temporary chunk %s", path, exc_info=True)
