"""Faster-Whisper transcription with global timestamp offsets and language detection."""
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, List, Optional

import ctranslate2
from faster_whisper import WhisperModel

log = logging.getLogger(__name__)
SUPPORTED_MODELS = ["tiny", "base", "small", "medium", "large-v3"]


@dataclass
class TranscriptChunk:
    text: str
    start: float
    end: float
    segment_index: int
    confidence: float
    language: Optional[str] = None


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


class WhisperTranscriber:
    def __init__(self, model_size: str = "base", device: str = "auto"):
        if model_size not in SUPPORTED_MODELS:
            raise ValueError(f"Unsupported model: {model_size}")
        if device == "auto":
            self.device, self.compute_type = detect_device()
        elif device == "cuda":
            if ctranslate2.get_cuda_device_count() < 1:
                raise RuntimeError("CUDA was selected but no CUDA device is available. Choose CPU or Auto.")
            self.device, self.compute_type = "cuda", "float16"
        elif device == "cpu":
            self.device, self.compute_type = "cpu", "int8"
        else:
            raise ValueError("Device must be auto, cpu or cuda")
        log.info("Loading Whisper model %s on %s (%s)", model_size, self.device, self.compute_type)
        self.model = WhisperModel(model_size, device=self.device, compute_type=self.compute_type)

    def transcribe_chunk(
        self,
        audio_path: Path,
        global_offset: float,
        chunk_index: int,
    ) -> tuple[List[TranscriptChunk], Optional[str]]:
        segments_iter, info = self.model.transcribe(
            str(audio_path),
            language=None,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
            word_timestamps=False,
        )
        language = getattr(info, "language", None)
        results: List[TranscriptChunk] = []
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
        return results, language


def transcribe_full_audio(
    chunks: list,
    model_size: str = "base",
    device: str = "auto",
    progress_cb: Optional[Callable[[float], None]] = None,
) -> List[TranscriptChunk]:
    if not chunks:
        raise ValueError("No audio chunks were supplied for transcription")
    transcriber = WhisperTranscriber(model_size, device)
    all_segments: List[TranscriptChunk] = []
    failures = []
    for index, (chunk_path, offset) in enumerate(chunks):
        try:
            segments, _language = transcriber.transcribe_chunk(Path(chunk_path), float(offset), index)
            all_segments.extend(segments)
        except Exception as exc:
            log.exception("Transcription failed for chunk %s", index)
            failures.append((index, str(exc)))
        if progress_cb:
            progress_cb((index + 1) / len(chunks))
    if failures:
        failed_indices = [item[0] for item in failures]
        raise RuntimeError(f"Transcription failed for audio chunks {failed_indices}: {failures[0][1]}")
    all_segments.sort(key=lambda item: item.start)
    return all_segments
