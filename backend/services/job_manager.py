"""Background job orchestration for download, chunking, Whisper and indexing."""

import asyncio
import atexit
import datetime as dt
import signal
import tempfile
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from config import get_logger, settings
from database import SessionLocal
from models import AppSetting, ProcessingJob, ProcessingStatus, TranscriptSegment, Video

from services.audio_processor import (
    cleanup_chunks,
    estimate_chunk_disk_usage,
    split_audio_into_chunks,
)
from services.downloader import check_disk_space, download_audio
from services.indexer import index_video_segments
from services.transcriber import (
    check_memory_available,
    estimate_model_memory,
    transcribe_full_audio,
)

log = get_logger(__name__)
_cancel_events: dict[str, threading.Event] = {}
_cancel_lock = threading.Lock()
_shutdown_event = threading.Event()
_active_jobs: dict[str, asyncio.Task] = {}
_active_jobs_lock = threading.Lock()
_temp_dirs: dict[str, Path] = {}  # Track temp directories per job for cleanup
_temp_dirs_lock = threading.Lock()


@dataclass
class ResourceQuota:
    """Resource quotas for a transcription job."""

    max_duration_seconds: int = 0  # 0 = unlimited
    max_memory_mb: int = 4096
    max_disk_mb: int = 10240  # 10GB
    timeout_seconds: int = 6 * 60 * 60  # 6 hours

    @classmethod
    def from_settings(cls) -> "ResourceQuota":
        return cls(
            max_duration_seconds=settings.max_video_duration_seconds,
            max_memory_mb=settings.max_job_memory_mb,
            max_disk_mb=10240,
            timeout_seconds=settings.job_timeout_seconds,
        )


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
        download_dir = (
            download_setting.value
            if download_setting and download_setting.value
            else settings.download_dir
        )
        return video.id, video.youtube_id, video.model_used, download_dir


def _index_video_in_worker(video_id: str) -> int:
    with SessionLocal() as db:
        return index_video_segments(video_id, db, settings.semantic_search_enabled)


def register_active_job(job_id: str, task: asyncio.Task) -> None:
    """Register an active background job for graceful shutdown tracking."""
    with _active_jobs_lock:
        _active_jobs[job_id] = task


def unregister_active_job(job_id: str) -> None:
    """Unregister a completed/failed/cancelled job."""
    with _active_jobs_lock:
        _active_jobs.pop(job_id, None)


def get_active_job_count() -> int:
    """Get the number of currently active background jobs."""
    with _active_jobs_lock:
        return len(_active_jobs)


async def wait_for_active_jobs(timeout: float = 30.0) -> bool:
    """Wait for all active jobs to complete or timeout.

    Returns True if all jobs completed, False if timeout.
    """
    start = asyncio.get_event_loop().time()
    while True:
        with _active_jobs_lock:
            if not _active_jobs:
                return True

        if asyncio.get_event_loop().time() - start > timeout:
            return False

        await asyncio.sleep(0.5)


async def graceful_shutdown(signal_name: str = "SIGTERM") -> None:
    """Initiate graceful shutdown of all background jobs."""
    log.info("Graceful shutdown initiated", signal=signal_name)
    _shutdown_event.set()

    # Cancel all active jobs
    with _active_jobs_lock:
        for job_id, task in _active_jobs.items():
            log.info("Cancelling job during shutdown", job_id=job_id)
            cancel_job(job_id)
            if not task.done():
                task.cancel()

    # Wait for jobs to finish cancellation
    await wait_for_active_jobs(timeout=30.0)

    with _active_jobs_lock:
        remaining = len(_active_jobs)

    if remaining > 0:
        log.warning("Some jobs did not complete during shutdown", remaining=remaining)
    else:
        log.info("All jobs completed during graceful shutdown")


def setup_signal_handlers() -> None:
    """Set up signal handlers for graceful shutdown."""

    def signal_handler(signum, frame):
        signal_name = signal.Signals(signum).name
        log.info("Received shutdown signal", signal=signal_name)
        asyncio.create_task(graceful_shutdown(signal_name))

    # Only set up signal handlers in main thread
    try:
        signal.signal(signal.SIGTERM, signal_handler)
        signal.signal(signal.SIGINT, signal_handler)
    except (ValueError, OSError):
        # Not in main thread or signals not supported
        pass


def is_shutting_down() -> bool:
    """Check if shutdown has been initiated."""
    return _shutdown_event.is_set()


@contextmanager
def job_temp_directory(job_id: str) -> Iterator[Path]:
    """Context manager for job-specific temporary directory with guaranteed cleanup.

    Creates a temp directory for the job, tracks it, and ensures cleanup on exit.
    """
    temp_dir = Path(tempfile.mkdtemp(prefix=f"vss_job_{job_id}_"))
    with _temp_dirs_lock:
        _temp_dirs[job_id] = temp_dir
    log.debug("Created job temp directory", job_id=job_id, path=str(temp_dir))
    try:
        yield temp_dir
    finally:
        # Clean up temp directory
        try:
            import shutil

            shutil.rmtree(temp_dir, ignore_errors=True)
            log.debug("Cleaned up job temp directory", job_id=job_id, path=str(temp_dir))
        except OSError as exc:
            log.warning(
                "Could not remove job temp directory",
                job_id=job_id,
                path=str(temp_dir),
                error=str(exc),
            )
        finally:
            with _temp_dirs_lock:
                _temp_dirs.pop(job_id, None)


def cleanup_job_temp_dir(job_id: str) -> None:
    """Clean up a job's temporary directory if it exists."""
    with _temp_dirs_lock:
        temp_dir = _temp_dirs.pop(job_id, None)
    if temp_dir and temp_dir.exists():
        try:
            import shutil

            shutil.rmtree(temp_dir, ignore_errors=True)
            log.debug("Cleaned up job temp directory", job_id=job_id, path=str(temp_dir))
        except OSError as exc:
            log.warning(
                "Could not remove job temp directory",
                job_id=job_id,
                path=str(temp_dir),
                error=str(exc),
            )


def register_cleanup_on_exit() -> None:
    """Register cleanup of all tracked temp directories on process exit."""

    def cleanup_all():
        with _temp_dirs_lock:
            for job_id, temp_dir in list(_temp_dirs.items()):
                try:
                    import shutil

                    shutil.rmtree(temp_dir, ignore_errors=True)
                    log.info(
                        "Cleaned up orphaned temp directory on exit",
                        job_id=job_id,
                        path=str(temp_dir),
                    )
                except OSError:
                    pass

    atexit.register(cleanup_all)


# Register cleanup on module load
register_cleanup_on_exit()


def recover_interrupted_jobs() -> list[str]:
    """Recover jobs that were interrupted by a crash/restart.

    Returns list of job IDs that were recovered and re-queued.
    """
    recovered = []
    with SessionLocal() as db:
        # Find jobs that were in progress but not completed
        interrupted_jobs = (
            db.query(ProcessingJob)
            .filter(
                ProcessingJob.status.in_(
                    [
                        ProcessingStatus.PENDING,
                        ProcessingStatus.DOWNLOADING,
                        ProcessingStatus.PROCESSING,
                        ProcessingStatus.TRANSCRIBING,
                        ProcessingStatus.INDEXING,
                    ]
                )
            )
            .all()
        )

        for job in interrupted_jobs:
            video = db.query(Video).filter_by(id=job.video_id).first()
            if video and video.status in {
                ProcessingStatus.PENDING,
                ProcessingStatus.DOWNLOADING,
                ProcessingStatus.PROCESSING,
                ProcessingStatus.TRANSCRIBING,
                ProcessingStatus.INDEXING,
            }:
                # Reset job to pending for retry
                job.status = ProcessingStatus.PENDING
                job.progress = 0.0
                job.current_step = "Recovery: re-queued after restart"
                job.error_message = None
                job.retry_count += 1
                video.status = ProcessingStatus.PENDING
                recovered.append(job.id)
                log.info("Recovered interrupted job", job_id=job.id, video_id=job.video_id)

        if recovered:
            db.commit()

    return recovered


def check_resource_quotas(
    job_id: str, quota: ResourceQuota, start_time: float
) -> tuple[bool, str | None]:
    """Check if job is within resource quotas.

    Args:
        job_id: Job identifier.
        quota: ResourceQuota to enforce.
        start_time: Job start time (monotonic).

    Returns:
        Tuple of (within_quotas, error_message).
    """
    # Check timeout
    elapsed = time.monotonic() - start_time
    if quota.timeout_seconds > 0 and elapsed > quota.timeout_seconds:
        return False, f"Job exceeded maximum runtime of {quota.timeout_seconds} seconds"

    # Check memory
    has_mem, available_mb, percent_used = check_memory_available(quota.max_memory_mb)
    if not has_mem:
        return False, (
            f"Insufficient memory: {available_mb:.0f} MB available, "
            f"{quota.max_memory_mb} MB required"
        )
    if percent_used > settings.max_memory_percent:
        log.warning(
            "High memory usage during job",
            job_id=job_id,
            percent_used=round(percent_used, 1),
        )

    return True, None


async def start_transcription_job(job_id: str, url: str, model: str | None, device: str | None):
    audio_path = None
    chunk_paths = []
    current_task = asyncio.current_task()
    if current_task is not None:
        register_active_job(job_id, current_task)

    quota = ResourceQuota.from_settings()
    start_time = time.monotonic()

    try:
        video_id, youtube_id, saved_model, download_dir = _get_job_video(job_id)
        chosen_model = model or saved_model or "base"

        if _is_cancelled(job_id) or is_shutting_down():
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled before start")
            return

        # Check disk space before starting
        has_space, free_gb = check_disk_space(Path(download_dir))
        if not has_space:
            _update_job(
                job_id,
                ProcessingStatus.FAILED,
                0.0,
                "Insufficient disk space",
                f"Only {free_gb:.2f} GB free, {settings.min_disk_space_gb} GB required",
            )
            return

        # Check memory for model loading
        estimated_mem = estimate_model_memory(chosen_model, device or "auto")
        has_mem, available_mb, _ = check_memory_available(estimated_mem)
        if not has_mem:
            _update_job(
                job_id,
                ProcessingStatus.FAILED,
                0.0,
                "Insufficient memory for model",
                f"Model requires ~{estimated_mem} MB, {available_mb:.0f} MB available",
            )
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

        if _is_cancelled(job_id) or is_shutting_down():
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after download")
            return

        # Check quotas
        within_quota, error = check_resource_quotas(job_id, quota, start_time)
        if not within_quota:
            _update_job(job_id, ProcessingStatus.FAILED, 0.0, "Resource quota exceeded", error)
            return

        # Use temporary chunk directory with guaranteed cleanup
        with job_temp_directory(job_id) as temp_chunk_dir:
            _update_job(job_id, ProcessingStatus.PROCESSING, 0.30, "Splitting audio into chunks")
            chunks_with_offsets = await asyncio.to_thread(
                split_audio_into_chunks, audio_path, temp_chunk_dir
            )
            chunk_paths = [chunk for chunk, _offset in chunks_with_offsets]

            if _is_cancelled(job_id) or is_shutting_down():
                _update_job(
                    job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after audio processing"
                )
                return

            # Check disk space for chunks
            estimated_chunks_mb = estimate_chunk_disk_usage(audio_path) / (1024**2)
            if estimated_chunks_mb > quota.max_disk_mb:
                _update_job(
                    job_id,
                    ProcessingStatus.FAILED,
                    0.0,
                    "Disk quota exceeded",
                    (
                        f"Chunks would require {estimated_chunks_mb:.0f} MB, "
                        f"limit {quota.max_disk_mb} MB"
                    ),
                )
                return

            within_quota, error = check_resource_quotas(job_id, quota, start_time)
            if not within_quota:
                _update_job(job_id, ProcessingStatus.FAILED, 0.0, "Resource quota exceeded", error)
                return

            _update_job(
                job_id, ProcessingStatus.TRANSCRIBING, 0.35, f"Loading Whisper {chosen_model} model"
            )

            def transcription_progress(fraction: float):
                if _is_cancelled(job_id) or is_shutting_down():
                    raise InterruptedError("Transcription cancelled by user")
                _update_job(
                    job_id,
                    ProcessingStatus.TRANSCRIBING,
                    0.35 + 0.55 * fraction,
                    f"Transcribing audio ({fraction:.0%})",
                )

            def memory_check():
                within_quota, error = check_resource_quotas(job_id, quota, start_time)
                if not within_quota:
                    raise RuntimeError(f"Resource quota exceeded: {error}")

            segments = await asyncio.to_thread(
                transcribe_full_audio,
                chunks_with_offsets,
                chosen_model,
                device or "auto",
                transcription_progress,
                memory_check,
            )

        # Chunk paths are cleaned up by context manager

        if _is_cancelled(job_id) or is_shutting_down():
            _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled after transcription")
            return

        within_quota, error = check_resource_quotas(job_id, quota, start_time)
        if not within_quota:
            _update_job(job_id, ProcessingStatus.FAILED, 0.0, "Resource quota exceeded", error)
            return

        _update_job(
            job_id, ProcessingStatus.INDEXING, 0.92, "Saving transcript and building search index"
        )
        with SessionLocal() as db:
            video = db.query(Video).filter_by(id=video_id).first()
            if video is None:
                raise ValueError("Video was deleted while transcription was running")
            # Replace segments atomically on retry instead of duplicating them.
            db.query(TranscriptSegment).filter_by(video_id=video_id).delete(
                synchronize_session=False
            )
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
            video.completed_at = dt.datetime.now(dt.UTC).replace(tzinfo=None)
            db.commit()

        _update_job(
            job_id,
            ProcessingStatus.COMPLETED,
            1.0,
            f"Completed: {index_count} transcript segments indexed",
        )
        log.info("Transcription job %s completed (%s segments)", job_id, index_count)

    except InterruptedError as exc:
        _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled", str(exc))
    except asyncio.CancelledError:
        log.info("Transcription job %s was cancelled", job_id)
        _update_job(job_id, ProcessingStatus.CANCELLED, 0.0, "Cancelled during shutdown")
        raise
    except RuntimeError as exc:
        if "Resource quota exceeded" in str(exc):
            _update_job(job_id, ProcessingStatus.FAILED, 0.0, "Resource quota exceeded", str(exc))
        else:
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
        cleanup_job_temp_dir(job_id)
        with _cancel_lock:
            _cancel_events.pop(job_id, None)
        unregister_active_job(job_id)


async def retry_job(job_id: str):
    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).first()
        if job is None:
            return
        video = db.query(Video).filter_by(id=job.video_id).first()
        if video is None:
            return

        # Exponential backoff: wait longer between retries
        max_retries = 5
        if job.retry_count >= max_retries:
            job.status = ProcessingStatus.FAILED
            job.error_message = (
                f"Maximum retries ({max_retries}) exceeded. Moved to dead-letter queue."
            )
            job.current_step = "Dead-letter queue"
            video.status = ProcessingStatus.FAILED
            db.commit()
            log.error("Job moved to dead-letter queue after max retries", job_id=job_id)
            return

        job.retry_count += 1
        job.error_message = None
        job.progress = 0.0
        job.status = ProcessingStatus.PENDING
        job.current_step = f"Retry {job.retry_count} queued (backoff)"
        video.status = ProcessingStatus.PENDING
        db.commit()

        # Calculate backoff delay: 2^retry_count * 10 seconds (10s, 20s, 40s, 80s, 160s)
        backoff_seconds = min(2**job.retry_count * 10, 300)  # Cap at 5 minutes
        log.info(
            "Scheduling retry with backoff",
            job_id=job_id,
            retry=job.retry_count,
            backoff_seconds=backoff_seconds,
        )

        await asyncio.sleep(backoff_seconds)

        url = f"https://www.youtube.com/watch?v={video.youtube_id}"
        model = video.model_used
    await start_transcription_job(job_id, url, model, "auto")
