"""Faster-Whisper transcription with global timestamp offsets and language detection."""

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import ctranslate2
import psutil
from config import get_logger, settings
from faster_whisper import WhisperModel

log = get_logger(__name__)
SUPPORTED_MODELS = ["tiny", "base", "small", "medium", "large-v3"]

# Approximate memory requirements per model (CPU int8, CUDA float16)
# These are rough estimates for the model weights only
MODEL_MEMORY_ESTIMATES_MB = {
    "tiny": {"cpu": 150, "cuda": 300},
    "base": {"cpu": 300, "cuda": 500},
    "small": {"cpu": 600, "cuda": 1000},
    "medium": {"cpu": 1500, "cuda": 2500},
    "large-v3": {"cpu": 3000, "cuda": 5000},
}


@dataclass
class TranscriptChunk:
    text: str
    start: float
    end: float
    segment_index: int
    confidence: float
    language: str | None = None


def detect_device() -> tuple[str, str]:
    """Check CTranslate2 CUDA support without importing the large PyTorch package."""
    try:
        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16"
    except Exception:
        log.debug("CUDA probe failed; using CPU", exc_info=True)
    return "cpu", "int8"


def get_default_model() -> str:
    device, _ = detect_device()
    return "small" if device == "cuda" else "base"


def check_memory_available(required_mb: int) -> tuple[bool, float, float]:
    """Check if sufficient system memory is available.

    Args:
        required_mb: Required memory in MB.

    Returns:
        Tuple of (has_memory, available_mb, percent_used).
    """
    mem = psutil.virtual_memory()
    available_mb = mem.available / (1024**2)
    percent_used = mem.percent
    return available_mb >= required_mb, available_mb, percent_used


def estimate_model_memory(model_size: str, device: str) -> int:
    """Estimate memory required for a Whisper model.

    Args:
        model_size: Whisper model size.
        device: 'cpu' or 'cuda'.

    Returns:
        Estimated memory in MB.
    """
    estimates = MODEL_MEMORY_ESTIMATES_MB.get(model_size, {"cpu": 1000, "cuda": 2000})
    base_mem = estimates.get(device, estimates["cpu"])
    # Add overhead for audio processing, Python runtime, etc.
    return int(base_mem * 1.5)


class WhisperTranscriber:
    def __init__(self, model_size: str = "base", device: str = "auto"):
        if model_size not in SUPPORTED_MODELS:
            raise ValueError(f"Unsupported model: {model_size}")
        if device == "auto":
            self.device, self.compute_type = detect_device()
        elif device == "cuda":
            if ctranslate2.get_cuda_device_count() < 1:
                raise RuntimeError(
                    "CUDA was selected but no CUDA device is available. Choose CPU or Auto."
                )
            self.device, self.compute_type = "cuda", "float16"
        elif device == "cpu":
            self.device, self.compute_type = "cpu", "int8"
        else:
            raise ValueError("Device must be auto, cpu or cuda")

        # Check memory before loading model
        estimated_mem_mb = estimate_model_memory(model_size, self.device)
        has_mem, available_mb, percent_used = check_memory_available(estimated_mem_mb)
        if not has_mem:
            log.warning(
                "Low memory for model loading",
                model=model_size,
                device=self.device,
                estimated_mb=estimated_mem_mb,
                available_mb=round(available_mb, 1),
                percent_used=round(percent_used, 1),
            )
        elif percent_used > settings.max_memory_percent:
            log.warning(
                "High memory usage before model load",
                percent_used=round(percent_used, 1),
                threshold=settings.max_memory_percent,
            )

        log.info("Loading Whisper model %s on %s (%s)", model_size, self.device, self.compute_type)
        self.model = WhisperModel(model_size, device=self.device, compute_type=self.compute_type)
        self.model_size = model_size

    def transcribe_chunk(
        self,
        audio_path: Path,
        global_offset: float,
        chunk_index: int,
        memory_check_callback: Callable[[], None] | None = None,
    ) -> tuple[list[TranscriptChunk], str | None]:
        segments_iter, info = self.model.transcribe(
            str(audio_path),
            language=None,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
            word_timestamps=False,
        )
        language = getattr(info, "language", None)
        results: list[TranscriptChunk] = []
        for index, segment in enumerate(segments_iter):
            text = segment.text.strip()
            if not text:
                continue
            results.append(
                TranscriptChunk(
                    text=text,
                    start=round(float(segment.start) + global_offset, 3),
                    end=round(float(segment.end) + global_offset, 3),
                    segment_index=chunk_index * 100000 + index,
                    confidence=float(getattr(segment, "avg_logprob", 0.0)),
                    language=language,
                )
            )
            # Periodic memory check during transcription
            if memory_check_callback and index % 10 == 0:
                memory_check_callback()
        return results, language


def transcribe_full_audio(
    chunks: list[tuple[Path, float]],
    model_size: str = "base",
    device: str = "auto",
    progress_cb: Callable[[float], None] | None = None,
    memory_check_callback: Callable[[], None] | None = None,
) -> list[TranscriptChunk]:
    if not chunks:
        raise ValueError("No audio chunks were supplied for transcription")
    transcriber = WhisperTranscriber(model_size, device)
    all_segments: list[TranscriptChunk] = []
    failures = []
    for index, (chunk_path, offset) in enumerate(chunks):
        try:
            segments, _language = transcriber.transcribe_chunk(
                Path(chunk_path), float(offset), index, memory_check_callback
            )
            all_segments.extend(segments)
        except Exception as exc:
            log.exception("Transcription failed for chunk %s", index)
            failures.append((index, str(exc)))
        if progress_cb:
            progress_cb((index + 1) / len(chunks))
    if failures:
        failed_indices = [item[0] for item in failures]
        raise RuntimeError(
            f"Transcription failed for audio chunks {failed_indices}: {failures[0][1]}"
        )
    all_segments.sort(key=lambda item: item.start)
    return all_segments
