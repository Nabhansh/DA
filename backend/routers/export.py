"""Transcript exports as plain text and CSV."""

import csv
import io

from database import get_db
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from models import TranscriptSegment, Video
from sqlalchemy.orm import Session

router = APIRouter()


def format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    hours, remainder = divmod(total, 3600)
    minutes, seconds = divmod(remainder, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}"


def _load_video_segments(video_id: str, db: Session):
    video = db.query(Video).filter_by(id=video_id).first()
    if video is None:
        raise HTTPException(status_code=404, detail="Video not found")
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    return video, segments


@router.get("/{video_id}/txt")
def export_txt(video_id: str, db: Session = Depends(get_db)):
    video, segments = _load_video_segments(video_id, db)
    lines = [
        f"# {video.title}\n",
        f"# Channel: {video.channel or 'Unknown'}\n",
        f"# Language: {video.language or 'Auto-detected'}\n\n",
    ]
    for segment in segments:
        text = segment.edited_text or segment.text
        start = format_timestamp(segment.start_seconds)
        end = format_timestamp(segment.end_seconds)
        lines.append(f"[{start} --> {end}]\n{text}\n\n")
    payload = "".join(lines).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(payload),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{video.youtube_id}.txt"'},
    )


@router.get("/{video_id}/csv")
def export_csv(video_id: str, db: Session = Depends(get_db)):
    video, segments = _load_video_segments(video_id, db)
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["index", "start", "end", "start_seconds", "end_seconds", "text"])
    for segment in segments:
        writer.writerow(
            [
                segment.segment_index,
                format_timestamp(segment.start_seconds),
                format_timestamp(segment.end_seconds),
                segment.start_seconds,
                segment.end_seconds,
                segment.edited_text or segment.text,
            ]
        )
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8-sig")),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{video.youtube_id}.csv"'},
    )
