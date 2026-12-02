"""FFmpeg helpers for probing and splitting long audio into timestamped chunks."""

import json
import shutil
import subprocess  # nosec B404
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from config import get_logger

log = get_logger(__name__)
CHUNK_DURATION = 600


def _find_executable(name: str) -> str | None:
    """Return the absolute, resolved path of an executable found on PATH."""
    executable = shutil.which(name)
    if executable is None:
        return None

    return str(Path(executable).resolve())


def _get_ffmpeg_tools() -> tuple[str, str]:
    """Resolve FFmpeg and FFprobe executable paths."""
    ffmpeg_path = _find_executable("ffmpeg")
    ffprobe_path = _find_executable("ffprobe")

    if ffmpeg_path is None or ffprobe_path is None:
        raise RuntimeError("FFmpeg and FFprobe are required. Install ffmpeg-free on Fedora.")

    return ffmpeg_path, ffprobe_path


def check_ffmpeg() -> bool:
    """Check whether both FFmpeg and FFprobe are available."""
    return _find_executable("ffmpeg") is not None and _find_executable("ffprobe") is not None


def get_audio_duration(path: Path) -> float:
    """Get the duration of an audio file using FFprobe."""
    if not check_ffmpeg():
        raise RuntimeError("FFmpeg and FFprobe are required. Install ffmpeg-free on Fedora.")

    _, ffprobe_path = _get_ffmpeg_tools()
    audio_path = Path(path).expanduser().resolve()

    result = subprocess.run(  # nosec B603
        [
            ffprobe_path,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "json",
            str(audio_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )

    payload = json.loads(result.stdout or "{}")
    duration = float(payload.get("format", {}).get("duration") or 0)

    if duration <= 0:
        raise ValueError(f"Could not determine audio duration for {path}")

    return duration


@contextmanager
def temporary_chunk_directory(base_dir: Path | None = None) -> Iterator[Path]:
    """Create a temporary directory for audio chunks with guaranteed cleanup.

    Args:
        base_dir: Optional parent directory. If None, uses system temp directory.

    Yields:
        Path to the temporary directory.

    The directory and all its contents are removed on exit, even if an exception occurs.
    """
    if base_dir is None:
        base_dir = Path(tempfile.gettempdir())

    temp_dir = Path(tempfile.mkdtemp(prefix="vss_chunks_", dir=base_dir))

    try:
        log.debug("Created temporary chunk directory", path=str(temp_dir))
        yield temp_dir
    finally:
        try:
            shutil.rmtree(temp_dir, ignore_errors=True)
            log.debug("Cleaned up temporary chunk directory", path=str(temp_dir))
        except OSError as exc:
            log.warning(
                "Could not remove temporary chunk directory",
                path=str(temp_dir),
                error=str(exc),
            )


def split_audio_into_chunks(
    audio_path: Path,
    output_dir: Path,
    chunk_duration: int = CHUNK_DURATION,
) -> list[tuple[Path, float]]:
    """Return (chunk_path, global_start_offset_seconds) pairs.

    Args:
        audio_path: Path to the source audio file.
        output_dir: Directory where chunks will be created.
        chunk_duration: Duration of each chunk in seconds (minimum 30).

    Returns:
        List of (chunk_path, offset_seconds) tuples.
    """
    if chunk_duration < 30:
        raise ValueError("chunk_duration must be at least 30 seconds")

    ffmpeg_path, _ = _get_ffmpeg_tools()

    source_path = Path(audio_path).expanduser().resolve()
    duration = get_audio_duration(source_path)

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    chunks: list[tuple[Path, float]] = []

    for index, start in enumerate(range(0, int(duration + 0.999), chunk_duration)):
        chunk_path = output_dir / f"chunk_{index:04d}.wav"

        command = [
            ffmpeg_path,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            str(start),
            "-i",
            str(source_path),
            "-t",
            str(chunk_duration),
            "-vn",
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(chunk_path.resolve()),
        ]

        subprocess.run(  # nosec B603
            command,
            capture_output=True,
            text=True,
            check=True,
        )

        if not chunk_path.exists() or chunk_path.stat().st_size == 0:
            raise RuntimeError(f"FFmpeg did not create audio chunk {chunk_path}")

        chunks.append((chunk_path, float(start)))
        log.info("Created audio chunk", index=index, offset_seconds=start)

    return chunks


def cleanup_chunks(chunk_paths: list[Path]) -> None:
    """Clean up chunk files, logging any failures."""
    for path in chunk_paths:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            log.warning("Could not remove temporary chunk", path=str(path), exc_info=True)


def estimate_audio_size(duration_seconds: float, bitrate_kbps: int = 192) -> int:
    """Estimate the size of an audio file in bytes.

    Args:
        duration_seconds: Duration of the audio in seconds.
        bitrate_kbps: Audio bitrate in kbps (default 192 for MP3).

    Returns:
        Estimated file size in bytes.
    """
    return int((bitrate_kbps * 1000 / 8) * duration_seconds)


def estimate_chunk_disk_usage(
    audio_path: Path,
    chunk_duration: int = CHUNK_DURATION,
    wav_bitrate_kbps: int = 256,
) -> int:
    """Estimate disk space needed for chunking an audio file.

    Returns:
        Estimated bytes needed for all WAV chunks.
    """
    if chunk_duration < 30:
        raise ValueError("chunk_duration must be at least 30 seconds")

    duration = get_audio_duration(audio_path)
    num_chunks = int((duration + chunk_duration - 1) // chunk_duration)

    # Each chunk is chunk_duration seconds of 16kHz mono PCM (256 kbps).
    bytes_per_chunk = int((wav_bitrate_kbps * 1000 / 8) * chunk_duration)

    return num_chunks * bytes_per_chunk
