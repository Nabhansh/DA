import sqlite3
import tempfile
import uuid
from pathlib import Path

import httpx
import pytest
from database import SessionLocal
from main import app
from models import ProcessingJob, ProcessingStatus, TranscriptSegment, Video


@pytest.fixture
async def client():
    """Use async ASGI transport; synchronous TestClient hangs in this runtime."""
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
        headers={"X-VSS-Backend-Token": "test-backend-token"},
    ) as test_client:
        yield test_client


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


async def test_health_and_root(client):
    assert (await client.get("/api/health")).json() == {"status": "ok"}


async def test_application_lifespan_recovers_and_shuts_down(monkeypatch):
    import main

    events: list[str] = []

    def recover():
        events.append("recovered")
        return []

    monkeypatch.setattr(main, "recover_interrupted_jobs", recover)

    async def shutdown(reason):
        events.append(reason)

    monkeypatch.setattr(main, "graceful_shutdown", shutdown)
    async with app.router.lifespan_context(app):
        assert events == ["recovered"]
    assert events == ["recovered", "application_shutdown"]


async def test_video_list_segments_edit_and_delete(client):
    video_id = create_video()
    response = await client.get("/api/videos/")
    assert response.status_code == 200
    video = next(item for item in response.json() if item["id"] == video_id)
    assert video["segment_count"] == 1

    segments = await client.get(f"/api/videos/{video_id}/segments")
    assert segments.status_code == 200
    segment_id = segments.json()[0]["id"]

    updated = await client.patch(
        f"/api/videos/segments/{segment_id}", json={"text": "Edited text."}
    )
    assert updated.status_code == 200
    assert updated.json()["text"] == "Edited text."

    assert (await client.delete(f"/api/videos/{video_id}")).json()["deleted"] is True


async def test_video_and_segment_routes_report_missing_resources(client):
    video_id = create_video()
    existing = await client.get(f"/api/videos/{video_id}")
    assert existing.status_code == 200
    assert existing.json()["segment_count"] == 1

    missing_video_id = str(uuid.uuid4())
    assert (await client.get(f"/api/videos/{missing_video_id}")).status_code == 404
    assert (await client.get(f"/api/videos/{missing_video_id}/segments")).status_code == 404
    assert (
        await client.patch(
            "/api/videos/segments/missing-segment",
            json={"text": "Updated"},
        )
    ).status_code == 404
    assert (await client.delete(f"/api/videos/{missing_video_id}")).status_code == 404


async def test_video_edit_and_delete_tolerate_missing_search_tables(client, monkeypatch, tmp_path):
    import routers.videos as videos

    video_id = create_video()
    with SessionLocal() as db:
        segment_id = db.query(TranscriptSegment).filter_by(video_id=video_id).one().id
        video = db.query(Video).filter_by(id=video_id).one()
        audio_directory = tmp_path / "audio"
        audio_directory.mkdir()
        audio_file = audio_directory / "audio.wav"
        audio_file.write_bytes(b"test audio")
        video.audio_path = str(audio_file)
        db.commit()

    empty_database = tmp_path / "without-search-index.db"
    sqlite3.connect(empty_database).close()
    monkeypatch.setattr(videos, "DB_PATH", str(empty_database))

    updated = await client.patch(
        f"/api/videos/segments/{segment_id}",
        json={"text": "Edited without FTS"},
    )
    assert updated.status_code == 200
    assert updated.json()["text"] == "Edited without FTS"

    deleted = await client.delete(f"/api/videos/{video_id}")
    assert deleted.status_code == 200
    assert not audio_directory.exists()


async def test_settings_get_and_update(client):
    before = await client.get("/api/settings/")
    assert before.status_code == 200
    response = await client.put("/api/settings/", json={"model": "tiny", "device": "cpu"})
    assert response.status_code == 200
    assert response.json()["model"] == "tiny"
    assert response.json()["device"] == "cpu"
    # Restore default values so this test does not change the local app configuration.
    await client.put("/api/settings/", json={"model": "base", "device": "auto"})


async def test_invalid_transcription_url_returns_400(client):
    response = await client.post("/api/transcription/start", json={"url": "https://example.com/"})
    assert response.status_code == 400


async def test_transcription_start_creates_job_and_cancel_retry_routes(client, monkeypatch):
    import routers.transcription as transcription

    monkeypatch.setattr(transcription, "validate_youtube_url", lambda _url: True)
    monkeypatch.setattr(transcription, "check_ffmpeg", lambda: True)

    async def metadata(_url):
        return {
            "id": "dQw4w9WgXcQ",
            "title": "Test",
            "channel": "Test",
            "thumbnail": None,
            "duration": 42,
        }

    async def no_op(*_args):
        return None

    monkeypatch.setattr(transcription, "extract_video_metadata", metadata)
    monkeypatch.setattr(transcription, "start_transcription_job", no_op)
    started = await client.post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert started.status_code == 200
    assert started.json()["status"] == "pending"

    video_id = started.json()["video_id"]
    job_id = started.json()["job_id"]
    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        job.status = ProcessingStatus.PROCESSING
        db.commit()

    cancelled: list[str] = []
    monkeypatch.setattr(transcription, "cancel_job", cancelled.append)
    cancel_response = await client.post(f"/api/transcription/job/{job_id}/cancel")
    assert cancel_response.json() == {"cancelled": True}
    assert cancelled == [job_id]

    with SessionLocal() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        job.status = ProcessingStatus.FAILED
        db.commit()
    monkeypatch.setattr(transcription, "retry_job", no_op)
    retry_response = await client.post(f"/api/transcription/job/{job_id}/retry")
    assert retry_response.json() == {"retrying": True}
    await client.delete(f"/api/videos/{video_id}")


async def test_exports_txt_and_csv(client):
    video_id = create_video()
    txt = await client.get(f"/api/export/{video_id}/txt")
    assert txt.status_code == 200
    assert "A test transcript segment." in txt.text
    assert "00:00:12" in txt.text

    csv = await client.get(f"/api/export/{video_id}/csv")
    assert csv.status_code == 200
    assert "index,start,end" in csv.text
    assert "A test transcript segment." in csv.text

    await client.delete(f"/api/videos/{video_id}")


async def test_search_returns_indexed_keyword_match(client):
    video_id = create_video()
    with SessionLocal() as db:
        segment = db.query(TranscriptSegment).filter_by(video_id=video_id).first()
        import sqlite3

        from database import DB_PATH

        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO fts_segments (video_id, segment_id, text) VALUES (?, ?, ?)",
                (video_id, segment.id, "gradient descent optimization"),
            )
    response = await client.get("/api/search/", params={"q": "gradient descent"})
    assert response.status_code == 200
    assert response.json()["count"] >= 1
    assert response.json()["results"][0]["video_id"] == video_id
    await client.delete(f"/api/videos/{video_id}")


async def test_database_restore_accepts_multipart_backup(client, monkeypatch):
    restored: list[str] = []
    monkeypatch.setattr("routers.settings.restore_database", lambda path: restored.append(path))

    with tempfile.NamedTemporaryFile(suffix=".db") as backup:
        with sqlite3.connect(backup.name) as conn:
            conn.execute("CREATE TABLE restore_check (value TEXT)")
        backup.seek(0)
        response = await client.post(
            "/api/settings/database/restore",
            files={"backup_file": ("backup.db", backup, "application/octet-stream")},
        )

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert len(restored) == 1
    assert not Path(restored[0]).exists()


async def test_database_restore_rejects_invalid_and_missing_multipart_uploads(client, monkeypatch):
    monkeypatch.setattr("routers.settings.restore_database", lambda _path: None)
    invalid = await client.post(
        "/api/settings/database/restore",
        files={"backup_file": ("backup.db", b"not a sqlite database", "application/octet-stream")},
    )
    missing = await client.post("/api/settings/database/restore")

    assert invalid.status_code == 400
    assert missing.status_code == 422


async def test_database_restore_enforces_upload_limit():
    from fastapi import HTTPException
    from routers.settings import restore_backup

    class OversizedUpload:
        async def read(self, size):
            assert size == 100 * 1024 * 1024 + 1
            return b"x" * size

        async def close(self):
            self.closed = True

    upload = OversizedUpload()
    with pytest.raises(HTTPException) as exc_info:
        await restore_backup(upload)
    assert exc_info.value.status_code == 413
    assert upload.closed


async def test_database_integrity_reports_sqlite_result(client, monkeypatch):
    monkeypatch.setattr("routers.settings.check_database_integrity", lambda: (False, ["bad page"]))
    response = await client.get("/api/settings/database/integrity")
    assert response.json() == {"healthy": False, "issues": ["bad page"]}
