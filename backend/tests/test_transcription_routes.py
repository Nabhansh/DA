import main
import pytest
from database import SessionLocal
from fastapi.testclient import TestClient
from models import AppSetting, ProcessingJob, ProcessingStatus, Video


def api_client():
    return TestClient(
        main.app,
        headers={"X-VSS-Backend-Token": "test-backend-token"},
    )


def youtube_metadata(**overrides):
    return {
        "id": "dQw4w9WgXcQ",
        "title": "Route test",
        "channel": "Test channel",
        "thumbnail": "",
        "duration": 30,
        **overrides,
    }


def patch_valid_transcription(monkeypatch, transcription, metadata=None):
    monkeypatch.setattr(transcription, "validate_youtube_url", lambda _url: True)
    monkeypatch.setattr(transcription, "check_ffmpeg", lambda: True)

    async def get_metadata(_url):
        if isinstance(metadata, Exception):
            raise metadata
        return metadata or youtube_metadata()

    async def start_job(*_args):
        return None

    monkeypatch.setattr(transcription, "extract_video_metadata", get_metadata)
    monkeypatch.setattr(transcription, "start_transcription_job", start_job)


def test_transcription_start_reports_missing_tools_and_invalid_stored_model(monkeypatch):
    import routers.transcription as transcription

    monkeypatch.setattr(transcription, "validate_youtube_url", lambda _url: True)
    monkeypatch.setattr(transcription, "check_ffmpeg", lambda: False)
    response = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert response.status_code == 503

    monkeypatch.setattr(transcription, "check_ffmpeg", lambda: True)
    with SessionLocal() as session:
        session.add(AppSetting(key="model", value="unsupported"))
        session.commit()
    response = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert response.status_code == 400
    with SessionLocal() as session:
        session.query(AppSetting).filter_by(key="model").delete()
        session.commit()


def test_transcription_start_reports_metadata_and_duration_failures(monkeypatch):
    import routers.transcription as transcription

    patch_valid_transcription(monkeypatch, transcription, RuntimeError("offline"))
    response = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert response.status_code == 422

    patch_valid_transcription(monkeypatch, transcription, youtube_metadata(duration=61))
    monkeypatch.setattr(transcription.settings, "max_video_duration_seconds", 60)
    response = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert response.status_code == 413
    monkeypatch.setattr(transcription.settings, "max_video_duration_seconds", 0)


def test_transcription_start_rejects_completed_and_active_duplicate_videos(monkeypatch):
    import routers.transcription as transcription

    patch_valid_transcription(monkeypatch, transcription)
    with SessionLocal() as session:
        session.add(
            Video(
                youtube_id="dQw4w9WgXcQ",
                title="Already complete",
                status=ProcessingStatus.COMPLETED,
            )
        )
        session.commit()
    completed = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert completed.status_code == 409

    with SessionLocal() as session:
        video = session.query(Video).filter_by(youtube_id="dQw4w9WgXcQ").one()
        video.status = ProcessingStatus.PROCESSING
        session.commit()
    active = api_client().post(
        "/api/transcription/start", json={"url": "https://youtu.be/dQw4w9WgXcQ"}
    )
    assert active.status_code == 409
    with SessionLocal() as session:
        session.query(Video).filter_by(youtube_id="dQw4w9WgXcQ").delete()
        session.commit()


def test_failed_job_can_be_restarted_with_current_settings(monkeypatch):
    import routers.transcription as transcription

    patch_valid_transcription(monkeypatch, transcription, youtube_metadata(duration="45"))
    with SessionLocal() as session:
        video = Video(
            youtube_id="dQw4w9WgXcQ",
            title="Failed attempt",
            status=ProcessingStatus.FAILED,
            model_used="tiny",
        )
        session.add(video)
        session.commit()
        video_id = video.id

    started = api_client().post(
        "/api/transcription/start",
        json={"url": "https://youtu.be/dQw4w9WgXcQ", "device": "cpu"},
    )
    assert started.status_code == 200
    assert started.json()["video_id"] == video_id
    with SessionLocal() as session:
        video = session.query(Video).filter_by(id=video_id).one()
        job = session.query(ProcessingJob).filter_by(video_id=video_id).one()
        assert video.status is ProcessingStatus.PENDING
        assert video.duration_seconds == 45
        assert video.title == "Route test"
        assert job.status is ProcessingStatus.PENDING
        session.delete(video)
        session.commit()


def test_job_status_and_terminal_cancel_retry_guards():
    import routers.transcription as transcription
    from fastapi import BackgroundTasks, HTTPException

    with SessionLocal() as session:
        video = Video(
            youtube_id="test-job-0001",
            title="Job status guards",
            status=ProcessingStatus.COMPLETED,
        )
        session.add(video)
        session.flush()
        job = ProcessingJob(video_id=video.id, status=ProcessingStatus.COMPLETED)
        session.add(job)
        session.commit()
        job_id = job.id
        session.expunge_all()

    with SessionLocal() as session:
        with pytest.raises(HTTPException) as missing_status:
            transcription.get_job_status("missing", session)
        assert missing_status.value.status_code == 404
        with pytest.raises(HTTPException) as missing_cancel:
            transcription.cancel("missing", session)
        assert missing_cancel.value.status_code == 404
        with pytest.raises(HTTPException) as terminal_cancel:
            transcription.cancel(job_id, session)
        assert terminal_cancel.value.status_code == 409
        with pytest.raises(HTTPException) as missing_retry:
            transcription.retry("missing", BackgroundTasks(), session)
        assert missing_retry.value.status_code == 404
        with pytest.raises(HTTPException) as completed_retry:
            transcription.retry(job_id, BackgroundTasks(), session)
        assert completed_retry.value.status_code == 409

    with SessionLocal() as session:
        session.query(Video).filter_by(youtube_id="test-job-0001").delete()
        session.commit()
