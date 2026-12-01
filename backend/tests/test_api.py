import uuid

from fastapi.testclient import TestClient

from main import app
from database import SessionLocal
from models import ProcessingStatus, TranscriptSegment, Video

client = TestClient(app)


def create_video():
    video_id = str(uuid.uuid4())
    with SessionLocal() as db:
        video = Video(
            id=video_id,
            youtube_id=uuid.uuid4().hex[:11],
            title="API test video",
            channel="Test channel",
            duration_seconds=60,
            status=ProcessingStatus.COMPLETED,
            language="en",
        )
        db.add(video)
        db.flush()
        db.add(
            TranscriptSegment(
                video_id=video_id,
                segment_index=0,
                start_seconds=12.0,
                end_seconds=18.0,
                text="A test transcript segment.",
            )
        )
        db.commit()
    return video_id


def test_health_and_root():
    assert client.get("/").status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}


def test_video_list_segments_edit_and_delete():
    video_id = create_video()
    response = client.get("/api/videos/")
    assert response.status_code == 200
    video = next(item for item in response.json() if item["id"] == video_id)
    assert video["segment_count"] == 1

    segments = client.get(f"/api/videos/{video_id}/segments")
    assert segments.status_code == 200
    segment_id = segments.json()[0]["id"]

    updated = client.patch(f"/api/videos/segments/{segment_id}", json={"text": "Edited text."})
    assert updated.status_code == 200
    assert updated.json()["text"] == "Edited text."

    assert client.delete(f"/api/videos/{video_id}").json()["deleted"] is True


def test_settings_get_and_update():
    before = client.get("/api/settings/")
    assert before.status_code == 200
    response = client.put("/api/settings/", json={"model": "tiny", "device": "cpu"})
    assert response.status_code == 200
    assert response.json()["model"] == "tiny"
    assert response.json()["device"] == "cpu"
    # Restore default values so this test does not change the local app configuration.
    client.put("/api/settings/", json={"model": "base", "device": "auto"})


def test_invalid_transcription_url_returns_400():
    response = client.post("/api/transcription/start", json={"url": "https://example.com/"})
    assert response.status_code == 400


def test_exports_txt_and_csv():
    video_id = create_video()
    txt = client.get(f"/api/export/{video_id}/txt")
    assert txt.status_code == 200
    assert "A test transcript segment." in txt.text
    assert "00:00:12" in txt.text

    csv = client.get(f"/api/export/{video_id}/csv")
    assert csv.status_code == 200
    assert "index,start,end" in csv.text
    assert "A test transcript segment." in csv.text

    client.delete(f"/api/videos/{video_id}")


def test_search_returns_indexed_keyword_match():
    video_id = create_video()
    with SessionLocal() as db:
        segment = db.query(TranscriptSegment).filter_by(video_id=video_id).first()
        from database import DB_PATH
        import sqlite3
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO fts_segments (video_id, segment_id, text) VALUES (?, ?, ?)",
                (video_id, segment.id, "gradient descent optimization"),
            )
    response = client.get("/api/search/", params={"q": "gradient descent"})
    assert response.status_code == 200
    assert response.json()["count"] >= 1
    assert response.json()["results"][0]["video_id"] == video_id
    client.delete(f"/api/videos/{video_id}")
