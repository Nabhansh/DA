"""Transcription job creation, status, cancellation and retry endpoints."""

from config import settings
from database import get_db
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from models import AppSetting, ProcessingJob, ProcessingStatus, Video
from schemas import JobResponse, JobStatus, TranscriptionRequest
from services.audio_processor import check_ffmpeg
from services.downloader import extract_video_metadata, validate_youtube_url
from services.job_manager import cancel_job, retry_job, start_transcription_job
from services.transcriber import SUPPORTED_MODELS
from sqlalchemy.orm import Session

router = APIRouter()


@router.post("/start", response_model=JobResponse)
async def start_transcription(
    request: TranscriptionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    if not validate_youtube_url(request.url):
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    if not check_ffmpeg():
        raise HTTPException(
            status_code=503, detail="FFmpeg and FFprobe are required for audio processing"
        )
    stored_settings = {row.key: row.value for row in db.query(AppSetting).all()}
    model = request.model or stored_settings.get("model") or settings.whisper_model
    device = request.device or stored_settings.get("device") or settings.default_device
    if model not in SUPPORTED_MODELS:
        raise HTTPException(status_code=400, detail=f"Unsupported model: {model}")
    try:
        metadata = await extract_video_metadata(request.url)
    except Exception as exc:
        raise HTTPException(
            status_code=422, detail=f"Could not retrieve YouTube metadata: {exc}"
        ) from exc

    duration = metadata.get("duration")
    if (
        settings.max_video_duration_seconds
        and isinstance(duration, int)
        and duration > settings.max_video_duration_seconds
    ):
        raise HTTPException(
            status_code=413,
            detail=(
                f"Video duration exceeds the configured limit "
                f"({settings.max_video_duration_seconds} seconds)"
            ),
        )

    video = db.query(Video).filter_by(youtube_id=metadata["id"]).first()
    if video and video.status == ProcessingStatus.COMPLETED:
        raise HTTPException(
            status_code=409,
            detail={"message": "This video has already been transcribed", "video_id": video.id},
        )
    if video and video.status in {
        ProcessingStatus.PENDING,
        ProcessingStatus.DOWNLOADING,
        ProcessingStatus.PROCESSING,
        ProcessingStatus.TRANSCRIBING,
        ProcessingStatus.INDEXING,
    }:
        raise HTTPException(
            status_code=409,
            detail={"message": "This video is already being processed", "video_id": video.id},
        )
    if video is None:
        video = Video(
            youtube_id=metadata["id"],
            title=metadata["title"],
            channel=metadata["channel"],
            thumbnail_url=metadata["thumbnail"],
            duration_seconds=metadata["duration"],
            model_used=model,
            status=ProcessingStatus.PENDING,
        )
        db.add(video)
    else:
        video.title = str(metadata.get("title", ""))
        video.channel = str(metadata.get("channel", ""))
        video.thumbnail_url = str(metadata.get("thumbnail", ""))
        dur = metadata.get("duration")
        video.duration_seconds = int(dur) if isinstance(dur, int | str) else 0
        video.model_used = model
        video.status = ProcessingStatus.PENDING

    db.commit()
    db.refresh(video)
    job = ProcessingJob(video_id=video.id, status=ProcessingStatus.PENDING, current_step="Queued")
    db.add(job)
    db.commit()
    db.refresh(job)
    background_tasks.add_task(start_transcription_job, job.id, request.url, model, device)
    return {"job_id": job.id, "video_id": video.id, "status": "pending"}


@router.get("/job/{job_id}", response_model=JobStatus)
def get_job_status(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.post("/job/{job_id}/cancel")
def cancel(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status in {
        ProcessingStatus.COMPLETED,
        ProcessingStatus.FAILED,
        ProcessingStatus.CANCELLED,
    }:
        raise HTTPException(status_code=409, detail=f"Cannot cancel a {job.status.value} job")
    cancel_job(job_id)
    return {"cancelled": True}


@router.post("/job/{job_id}/retry")
def retry(job_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status not in {ProcessingStatus.FAILED, ProcessingStatus.CANCELLED}:
        raise HTTPException(status_code=409, detail="Only failed or cancelled jobs can be retried")
    background_tasks.add_task(retry_job, job_id)
    return {"retrying": True}
