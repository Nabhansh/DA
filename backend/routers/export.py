from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from database import get_db
from models import Video, TranscriptSegment
import csv, io

router = APIRouter()


def format_timestamp(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


@router.get("/{video_id}/txt")
def export_txt(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter_by(id=video_id).first()
    if not video:
        raise HTTPException(404, "Video not found")
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    lines = [
        f"# {video.title}\n# Channel: {video.channel}\n# Language: {video.language}\n\n"
    ]
    for seg in segments:
        text = seg.edited_text or seg.text
        lines.append(
            f"[{format_timestamp(seg.start_seconds)} --> {format_timestamp(seg.end_seconds)}]\n{text}\n\n"
        )
    content = "".join(lines)
    return StreamingResponse(
        io.StringIO(content),
        media_type="text/plain",
        headers={
            "Content-Disposition": f'attachment; filename="{video.youtube_id}.txt"'
        },
    )


@router.get("/{video_id}/csv")
def export_csv(video_id: str, db: Session = Depends(get_db)):
    video = db.query(Video).filter_by(id=video_id).first()
    if not video:
        raise HTTPException(404, "Video not found")
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["index", "start", "end", "start_seconds", "end_seconds", "text"])
    for seg in segments:
        writer.writerow(
            [
                seg.segment_index,
                format_timestamp(seg.start_seconds),
                format_timestamp(seg.end_seconds),
                seg.start_seconds,
                seg.end_seconds,
                seg.edited_text or seg.text,
            ]
        )
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{video.youtube_id}.csv"'
        },
    )
