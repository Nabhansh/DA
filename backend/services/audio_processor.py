import subprocess, logging
from pathlib import Path
from typing import List, Tuple

log = logging.getLogger(__name__)
CHUNK_DURATION = 600  # 10 minutes in seconds


def check_ffmpeg() -> bool:
    try:
        subprocess.run(["ffmpeg", "-version"], capture_output=True, check=True)
        return True
    except (FileNotFoundError, subprocess.CalledProcessError):
        return False


def get_audio_duration(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_streams", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    import json

    data = json.loads(result.stdout)
    for stream in data.get("streams", []):
        if stream.get("codec_type") == "audio":
            return float(stream.get("duration", 0))
    return 0.0


def split_audio_into_chunks(
    audio_path: Path, output_dir: Path
) -> List[Tuple[Path, float]]:
    """Split audio into CHUNK_DURATION-second segments.
    Returns list of (chunk_path, global_start_offset_seconds)."""
    duration = get_audio_duration(audio_path)
    output_dir.mkdir(parents=True, exist_ok=True)
    chunks: List[Tuple[Path, float]] = []

    start = 0.0
    idx = 0
    while start < duration:
        chunk_path = output_dir / f"chunk_{idx:04d}.wav"
        cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            str(start),
            "-t",
            str(CHUNK_DURATION),
            "-i",
            str(audio_path),
            "-ar",
            "16000",  # 16 kHz mono required by Whisper
            "-ac",
            "1",
            "-f",
            "wav",
            str(chunk_path),
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        chunks.append((chunk_path, start))
        start += CHUNK_DURATION
        idx += 1
        log.info(f"Created chunk {idx}: offset={start}s")

    return chunks


def cleanup_chunks(chunk_paths: List[Path]):
    for p in chunk_paths:
        try:
            p.unlink()
        except OSError:
            pass
