import asyncio, logging
from pathlib import Path
from sqlalchemy.orm import Session
from database import SessionLocal
from models import ProcessingJob, Video, TranscriptSegment, ProcessingStatus
from services.downloader import download_audio
from services.audio_processor import split_audio_into_chunks, cleanup_chunks
from services.transcriber import transcribe_full_audio, get_default_model
from services.indexer import index_video_segments
from config import settings

log = logging.getLogger(__name__)
_cancel_flags: dict[str, bool] = {}


def cancel_job(job_id: str):
    _cancel_flags[job_id] = True


def _update_job(
    db: Session,
    job_id: str,
    status: ProcessingStatus,
    progress: float,
    step: str,
    error: str = None,
):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if job:
        job.status = status
        job.progress = progress
        job.current_step = step
        if error:
            job.error_message = error
        db.commit()


async def start_transcription_job(job_id: str, url: str, model: str, device: str):
    db = SessionLocal()
    model = model or get_default_model()
    audio_path = None
    chunk_paths = []

    try:
        if _cancel_flags.get(job_id):
            _update_job(
                db, job_id, ProcessingStatus.CANCELLED, 0, "Cancelled before start"
            )
            return

        job = db.query(ProcessingJob).filter_by(id=job_id).first()
        video = db.query(Video).filter_by(id=job.video_id).first()

        def progress_cb(pct: float):
            _update_job(
                db,
                job_id,
                ProcessingStatus.TRANSCRIBING,
                pct,
                f"Transcribing ({pct:.0%})",
            )

        _update_job(db, job_id, ProcessingStatus.DOWNLOADING, 0.05, "Downloading audio")
        audio_path = await download_audio(
            url, Path(settings.download_dir) / video.youtube_id, progress_cb
        )

        if _cancel_flags.get(job_id):
            _update_job(
                db, job_id, ProcessingStatus.CANCELLED, 0, "Cancelled after download"
            )
            return

        _update_job(
            db, job_id, ProcessingStatus.PROCESSING, 0.30, "Splitting audio into chunks"
        )
        chunks_with_offsets = split_audio_into_chunks(
            audio_path, audio_path.parent / "chunks"
        )
        chunk_paths = [c for c, _ in chunks_with_offsets]

        _update_job(
            db,
            job_id,
            ProcessingStatus.TRANSCRIBING,
            0.35,
            "Running Whisper transcription",
        )
        segments = transcribe_full_audio(
            chunks_with_offsets, model, device or "auto", progress_cb
        )

        _update_job(db, job_id, ProcessingStatus.INDEXING, 0.90, "Indexing transcript")
        for seg in segments:
            db_seg = TranscriptSegment(
                video_id=video.id,
                segment_index=seg.segment_index,
                start_seconds=seg.start,
                end_seconds=seg.end,
                text=seg.text,
                confidence=seg.confidence,
            )
            db.add(db_seg)
        db.commit()

        await index_video_segments(video.id, db)

        import datetime

        video.status = ProcessingStatus.COMPLETED
        video.completed_at = datetime.datetime.utcnow()
        db.commit()

        _update_job(db, job_id, ProcessingStatus.COMPLETED, 1.0, "Done")

    except Exception as e:
        log.exception(f"Job {job_id} failed: {e}")
        _update_job(db, job_id, ProcessingStatus.FAILED, 0, "Failed", str(e))
    finally:
        cleanup_chunks(chunk_paths)
        db.close()
        _cancel_flags.pop(job_id, None)


async def retry_job(job_id: str):
    db = SessionLocal()
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if job:
        video = db.query(Video).filter_by(id=job.video_id).first()
        job.retry_count += 1
        job.error_message = None
        db.commit()
        db.close()
        await start_transcription_job(
            job_id, f"https://youtu.be/{video.youtube_id}", video.model_used, "auto"
        )
