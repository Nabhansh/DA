"""Background job orchestration for download, chunking, Whisper and indexing."""
import asyncio
import datetime as dt
import logging
import threading
from pathlib import Path

from database import SessionLocal
from models import AppSetting, ProcessingJob, ProcessingStatus, TranscriptSegment, Video
from services.audio_processor import cleanup_chunks, split_audio_into_chunks
from services.downloader import download_audio
from services.indexer import index_video_segments
from services.transcriber import get_default_model, transcribe_full_audio
from config import settings

log = logging.getLogger(__name__)
_cancel_events: dict[str, threading.Event] = {}
_cancel_lock = threading.Lock()


def _is_cancelled(job_id: str) -> bool:
    with _cancel_lock:
        event = _cancel_events.get(job_id)
    return bool(event and event.is_set())


def cancel_job(job_id: str) -> bool:
    with _cancel_lock:
        event = _cancel_events.get(job_id)
        if event is None:
            event = threading.Event()
            _cancel_events[job_id] = event
        event.set()
    return True


def _update_job(
    job_id: str,
    status: ProcessingStatus | None = None,
    progress: float | None = None,
    step: str | None = None,
    error: str | None = None,
) -> None:
    # Always use a new session: yt-dlp callbacks and worker threads must not share sessions.
    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).first()
        if job is None:
            return
        if status is not None:
            job.status = status
        if progress is not None:
            job.progress = max(0.0, min(1.0, float(progress)))
        if step is not None:
            job.current_step = step
        if error is not None:
            job.error_message = error
        if status is not None:
            video = db.query(Video).filter_by(id=job.video_id).first()
            if video is not None:
                video.status = status
        db.commit()


def _get_job_video(job_id: str):
    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).first()
        if job is None:
            raise ValueError(f"Job {job_id} does not exist")
        video = db.query(Video).filter_by(id=job.video_id).first()
        if video is None:
            raise ValueError(f"Video for job {job_id} does not exist")
        download_setting = db.query(AppSetting).filter_by(key="download_dir").first()
        download_dir = download_setting.value if download_setting and download_setting.value else settings.download_dir
        return video.id, video.youtube_id, video.model_used, download_dir


def _index_video_in_worker(video_id: str) -> int:
    with SessionLocal() as db:
        return index_video_segments(video_id, db, settings.semantic_search_enabled)


async def start_transcription_job(job_id: str, url: str, model: str | None, device: str | None):
    audio_path = None
    chunk_paths = []
    try:
        video_id, youtube_id, saved_model, download_dir = _get_job_video(job_id)
        chosen_model = model or saved_model or get_default_model()

        if _is_cancelled(job_id):
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled before start")
            return

        _update_job(job_id, ProcessingStatus.DOWNLOADING, 0.02, "Downloading audio")
        audio_path = await download_audio(
            url,
            Path(download_dir) / youtube_id,
            lambda pct: _update_job(job_id, progress=min(0.30, pct), step="Downloading audio"),
        )
        with SessionLocal() as db:
            video = db.query(Video).filter_by(id=video_id).first()
            if video:
                video.audio_path = str(audio_path)
                db.commit()

        if _is_cancelled(job_id):
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after download")
            return

        _update_job(job_id, ProcessingStatus.PROCESSING, 0.30, "Splitting audio into 10-minute chunks")
        chunks_with_offsets = await asyncio.to_thread(
            split_audio_into_chunks, audio_path, audio_path.parent / "chunks"
        )
        chunk_paths = [chunk for chunk, _offset in chunks_with_offsets]

        if _is_cancelled(job_id):
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after audio processing")
            return

        _update_job(job_id, ProcessingStatus.TRANSCRIBING, 0.35, f"Loading Whisper {chosen_model} model")

        def transcription_progress(fraction: float):
            if _is_cancelled(job_id):
                raise InterruptedError("Transcription cancelled by user")
            _update_job(
                job_id,
                ProcessingStatus.TRANSCRIBING,
                0.35 + 0.55 * fraction,
                f"Transcribing audio ({fraction:.0%})",
            )

        segments = await asyncio.to_thread(
            transcribe_full_audio,
            chunks_with_offsets,
            chosen_model,
            device or "auto",
            transcription_progress,
        )

        if _is_cancelled(job_id):
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after transcription")
            return

        _update_job(job_id, ProcessingStatus.INDEXING, 0.92, "Saving transcript and building search index")
        with SessionLocal() as db:
            video = db.query(Video).filter_by(id=video_id).first()
            if video is None:
                raise ValueError("Video was deleted while transcription was running")
            # Replace segments atomically on retry instead of duplicating them.
            db.query(TranscriptSegment).filter_by(video_id=video_id).delete(synchronize_session=False)
            for segment in segments:
                db.add(
                    TranscriptSegment(
                        video_id=video_id,
                        segment_index=segment.segment_index,
                        start_seconds=segment.start,
                        end_seconds=segment.end,
                        text=segment.text,
                        confidence=segment.confidence,
                    )
                )
            languages = [segment.language for segment in segments if segment.language]
            if languages:
                video.language = max(set(languages), key=languages.count)
            video.status = ProcessingStatus.INDEXING
            db.commit()

        # FastEmbed model loading/vector generation can take time. Keep it off the
        # ASGI event loop so job polling and other API requests stay responsive.
        index_count = await asyncio.to_thread(_index_video_in_worker, video_id)
        with SessionLocal() as db:
            video = db.query(Video).filter_by(id=video_id).first()
            if video is None:
                raise ValueError("Video was deleted while indexing was running")
            video.status = ProcessingStatus.COMPLETED
            video.completed_at = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
            db.commit()

        _update_job(job_id, ProcessingStatus.COMPLETED, 1.0, f"Completed: {index_count} transcript segments indexed")
        log.info("Transcription job %s completed (%s segments)", job_id, index_count)

    except InterruptedError as exc:
        _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled", str(exc))
    except Exception as exc:
        log.exception("Transcription job %s failed", job_id)
        _update_job(job_id, ProcessingStatus.FAILED, 0.0, "Transcription failed", str(exc))
        try:
            video_id, _youtube_id, _model, _download_dir = _get_job_video(job_id)
            with SessionLocal() as db:
                video = db.query(Video).filter_by(id=video_id).first()
                if video and video.status != ProcessingStatus.COMPLETED:
                    video.status = ProcessingStatus.FAILED
                    db.commit()
        except Exception:
            log.exception("Could not update video status for failed job %s", job_id)
    finally:
        cleanup_chunks(chunk_paths)
        with _cancel_lock:
            _cancel_events.pop(job_id, None)


async def retry_job(job_id: str):
    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).first()
        if job is None:
            return
        video = db.query(Video).filter_by(id=job.video_id).first()
        if video is None:
            return
        job.retry_count += 1
        job.error_message = None
        job.progress = 0.0
        job.status = ProcessingStatus.PENDING
        job.current_step = "Retry queued"
        video.status = ProcessingStatus.PENDING
        db.commit()
        url = f"https://www.youtube.com/watch?v={video.youtube_id}"
        model = video.model_used
    await start_transcription_job(job_id, url, model, "auto")
