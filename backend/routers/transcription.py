from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Video, ProcessingJob, ProcessingStatus
from services.job_manager import start_transcription_job, cancel_job, retry_job
from services.downloader import extract_video_metadata, validate_youtube_url
import schemas

router = APIRouter()


@router.post("/start", response_model=schemas.JobResponse)
async def start_transcription(
    request: schemas.TranscriptionRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    if not validate_youtube_url(request.url):
        raise HTTPException(400, "Invalid YouTube URL")

    metadata = await extract_video_metadata(request.url)
    existing = db.query(Video).filter_by(youtube_id=metadata["id"]).first()
    if existing and existing.status == ProcessingStatus.COMPLETED:
        raise HTTPException(
            409,
            detail={"message": "Video already transcribed", "video_id": existing.id},
        )

    video = existing or Video(
        youtube_id=metadata["id"],
        title=metadata["title"],
        channel=metadata["channel"],
        thumbnail_url=metadata["thumbnail"],
        duration_seconds=metadata["duration"],
        model_used=request.model or "base",
        status=ProcessingStatus.PENDING,
    )
    db.merge(video)
    db.commit()

    job = ProcessingJob(video_id=video.id)
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(
        start_transcription_job, job.id, request.url, request.model, request.device
    )
    return {"job_id": job.id, "video_id": video.id, "status": "pending"}


@router.get("/job/{job_id}", response_model=schemas.JobStatus)
def get_job_status(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    return job


@router.post("/job/{job_id}/cancel")
def cancel(job_id: str, db: Session = Depends(get_db)):
    cancel_job(job_id)
    return {"cancelled": True}


@router.post("/job/{job_id}/retry")
async def retry(
    job_id: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db)
):
    job = db.query(ProcessingJob).filter_by(id=job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    background_tasks.add_task(retry_job, job_id)
    return {"retrying": True}
