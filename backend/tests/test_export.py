import uuid

import httpx
import pytest
from database import SessionLocal
from main import app
from models import TranscriptSegment, Video


@pytest.fixture
async def client():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
        headers={"X-VSS-Backend-Token": "test-backend-token"},
    ) as test_client:
        yield test_client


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


async def test_export_txt(client):
    with SessionLocal() as db:
        vid_id = create_test_video(db)
    response = await client.get(f"/api/export/{vid_id}/txt")
    assert response.status_code == 200
    assert "Segment 0" in response.text
    assert "00:00:00" in response.text


async def test_export_csv(client):
    with SessionLocal() as db:
        vid_id = create_test_video(db)
    response = await client.get(f"/api/export/{vid_id}/csv")
    assert response.status_code == 200
    lines = response.text.strip().split("\n")
    assert lines[0].lstrip("\ufeff").startswith("index,start")
    assert len(lines) == 4  # header + 3 segments
