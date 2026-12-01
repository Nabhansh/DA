"""Video library and transcript editing endpoints."""
import sqlite3
from pathlib import Path
import shutil

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import DB_PATH, get_db
from models import ProcessingJob, TranscriptSegment, Video
from schemas import SegmentUpdate

router = APIRouter()


def _status(status):
    return status.value if hasattr(status, "value") else str(status)


def serialize_video(video: Video) -> dict:
    return {
        "id": video.id,
        "youtube_id": video.youtube_id,
        "title": video.title,
        "channel": video.channel,
        "thumbnail_url": video.thumbnail_url,
        "duration_seconds": video.duration_seconds,
        "language": video.language,
        "status": _status(video.status),
        "model_used": video.model_used,
        "created_at": video.created_at,
        "completed_at": video.completed_at,
        "segment_count": len(video.segments),
    }


@router.get("/")
def list_videos(db: Session = Depends(get_db)):
    videos = db.query(Video).order_by(Video.created_at.desc()).all()
    return [serialize_video(video) for video in videos]


@router.get("/{video_id}")
def get_video(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter_by(id=video_id).first()
    if video is None:
        raise HTTPException(status_code=404, detail="Video not found")
    return serialize_video(video)


@router.get("/{video_id}/segments")
def list_segments(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter_by(id=video_id).first()
    if video is None:
        raise HTTPException(status_code=404, detail="Video not found")
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    return [
        {
            "id": item.id,
            "segment_index": item.segment_index,
            "start_seconds": item.start_seconds,
            "end_seconds": item.end_seconds,
            "text": item.text,
            "edited_text": item.edited_text,
            "confidence": item.confidence,
        }
        for item in segments
    ]


@router.patch("/segments/{segment_id}")
def update_segment(
    segment_id: str,
    payload: SegmentUpdate,
    db: Session = Depends(get_db),
):
    segment = db.query(TranscriptSegment).filter_by(id=segment_id).first()
    if segment is None:
        raise HTTPException(status_code=404, detail="Transcript segment not found")
    segment.edited_text = payload.text.strip()
    db.commit()
    db.refresh(segment)

    # Keep keyword search aligned with the edited text. Embeddings remain useful as a
    # semantic approximation until the user rebuilds the semantic index.
    try:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("DELETE FROM fts_segments WHERE segment_id = ?", (segment.id,))
            conn.execute(
                "INSERT INTO fts_segments (video_id, segment_id, text) VALUES (?, ?, ?)",
                (segment.video_id, segment.id, segment.edited_text),
            )
    except sqlite3.OperationalError:
        pass
    return {"id": segment.id, "text": segment.edited_text}


@router.delete("/{video_id}")
def delete_video(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter_by(id=video_id).first()
    if video is None:
        raise HTTPException(status_code=404, detail="Video not found")
    audio_path = Path(video.audio_path).parent if video.audio_path else None
    try:
        with sqlite3.connect(DB_PATH) as conn:
            try:
                conn.execute("DELETE FROM fts_segments WHERE video_id = ?", (video_id,))
            except sqlite3.OperationalError:
                pass
            conn.execute("DELETE FROM segment_embeddings WHERE video_id = ?", (video_id,))
            conn.commit()
    except sqlite3.Error:
        pass
    db.delete(video)
    db.commit()
    if audio_path and audio_path.exists():
        shutil.rmtree(audio_path, ignore_errors=True)
    return {"deleted": True, "video_id": video_id}
