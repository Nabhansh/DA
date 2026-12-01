import pytest
from fastapi.testclient import TestClient
from main import app
from database import SessionLocal
from models import Video, TranscriptSegment
import uuid

client = TestClient(app)


def create_test_video(db):
    vid = Video(
        id=str(uuid.uuid4()),
        youtube_id=uuid.uuid4().hex[:11],
        title="Test",
        channel="Ch",
        duration_seconds=60,
        status="completed",
    )
    db.add(vid)
    db.flush()
    for i in range(3):
        db.add(
            TranscriptSegment(
                id=str(uuid.uuid4()),
                video_id=vid.id,
                segment_index=i,
                start_seconds=i * 20.0,
                end_seconds=(i + 1) * 20.0,
                text=f"Segment {i}",
            )
        )
    db.commit()
    return vid.id


def test_export_txt():
    with SessionLocal() as db:
        vid_id = create_test_video(db)
    response = client.get(f"/api/export/{vid_id}/txt")
    assert response.status_code == 200
    assert "Segment 0" in response.text
    assert "00:00:00" in response.text


def test_export_csv():
    with SessionLocal() as db:
        vid_id = create_test_video(db)
    response = client.get(f"/api/export/{vid_id}/csv")
    assert response.status_code == 200
    lines = response.text.strip().split("\n")
    assert lines[0].lstrip("\ufeff").startswith("index,start")
    assert len(lines) == 4  # header + 3 segments
