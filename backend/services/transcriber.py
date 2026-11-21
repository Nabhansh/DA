import logging, torch
from pathlib import Path
from typing import List, Callable, Optional
from faster_whisper import WhisperModel
from dataclasses import dataclass

log = logging.getLogger(__name__)

SUPPORTED_MODELS = ["tiny", "base", "small", "medium", "large-v3"]


@dataclass
class TranscriptChunk:
    text: str
    start: float  # global seconds (offset already applied)
    end: float
    segment_index: int
    confidence: float


def detect_device() -> tuple[str, str]:
    """Returns (device, compute_type) based on hardware availability."""
    if torch.cuda.is_available():
        return "cuda", "float16"
    return "cpu", "int8"


def get_default_model() -> str:
    """Choose a sensible default: 'base' on CPU, 'small' on GPU."""
    device, _ = detect_device()
    return "small" if device == "cuda" else "base"


class WhisperTranscriber:
    _instance: Optional["WhisperTranscriber"] = None
    _current_model: Optional[str] = None

    def __init__(self, model_size: str = "base", device: str = "auto"):
        if device == "auto":
            self.device, self.compute_type = detect_device()
        else:
            self.device = device
            self.compute_type = "float16" if device == "cuda" else "int8"
        log.info(f"Loading Whisper model '{model_size}' on {self.device}")
        self.model = WhisperModel(
            model_size, device=self.device, compute_type=self.compute_type
        )
        self.model_size = model_size

    def transcribe_chunk(
        self,
        audio_path: Path,
        global_offset: float,
        chunk_index: int,
        progress_cb: Optional[Callable[[float], None]] = None,
    ) -> List[TranscriptChunk]:
        segments_iter, info = self.model.transcribe(
            str(audio_path),
            language=None,  # auto-detect per chunk
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
            word_timestamps=False,
        )
        log.info(
            f"Chunk {chunk_index}: detected language={info.language} prob={info.language_probability:.2f}"
        )

        results: List[TranscriptChunk] = []
        for i, seg in enumerate(segments_iter):
            results.append(
                TranscriptChunk(
                    text=seg.text.strip(),
                    start=round(seg.start + global_offset, 3),
                    end=round(seg.end + global_offset, 3),
                    segment_index=chunk_index * 10000 + i,
                    confidence=getattr(seg, "avg_logprob", 0.0),
                )
            )
            if progress_cb:
                progress_cb(i)
        return results


def transcribe_full_audio(
    chunks: list,  # List[Tuple[Path, float]] from audio_processor
    model_size: str = "base",
    device: str = "auto",
    progress_cb: Optional[Callable[[float], None]] = None,
) -> List[TranscriptChunk]:
    transcriber = WhisperTranscriber(model_size, device)
    all_segments: List[TranscriptChunk] = []
    failed_chunks = []

    for idx, (chunk_path, offset) in enumerate(chunks):
        log.info(f"Transcribing chunk {idx + 1}/{len(chunks)}: {chunk_path}")
        try:
            segs = transcriber.transcribe_chunk(chunk_path, offset, idx, progress_cb)
            all_segments.extend(segs)
            if progress_cb:
                progress_cb(0.3 + (idx + 1) / len(chunks) * 0.6)
        except Exception as e:
            log.error(f"Chunk {idx} failed: {e}")
            failed_chunks.append({"chunk": idx, "error": str(e)})

    if failed_chunks:
        log.warning(
            f"{len(failed_chunks)} chunk(s) failed to transcribe: {failed_chunks}"
        )
        # Non-silent: surface in job metadata
        raise RuntimeError(
            f"Partial transcription failure on chunks: {[f['chunk'] for f in failed_chunks]}"
        )

    all_segments.sort(key=lambda s: s.start)
    return all_segments
