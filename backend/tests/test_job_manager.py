import asyncio
import shutil
import uuid
from pathlib import Path
from types import SimpleNamespace

import pytest
import services.job_manager as job_manager
from models import AppSetting, Base, ProcessingJob, ProcessingStatus, TranscriptSegment, Video
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


@pytest.fixture
def job_db(monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    test_sessions = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(job_manager, "SessionLocal", test_sessions)

    with job_manager._cancel_lock:
        job_manager._cancel_events.clear()
    with job_manager._active_jobs_lock:
        job_manager._active_jobs.clear()
    with job_manager._temp_dirs_lock:
        job_manager._temp_dirs.clear()
    job_manager._shutdown_event.clear()

    yield test_sessions

    with job_manager._cancel_lock:
        job_manager._cancel_events.clear()
    with job_manager._active_jobs_lock:
        job_manager._active_jobs.clear()
    with job_manager._temp_dirs_lock:
        remaining_dirs = list(job_manager._temp_dirs.values())
        job_manager._temp_dirs.clear()
    for temp_dir in remaining_dirs:
        shutil.rmtree(temp_dir, ignore_errors=True)
    job_manager._shutdown_event.clear()
    engine.dispose()


@pytest.fixture
def job_temp_root(monkeypatch, tmp_path):
    root = tmp_path / "job-manager"
    root.mkdir(parents=True)

    def create_temp_dir(prefix: str) -> str:
        temp_dir = root / f"{prefix}{uuid.uuid4().hex}"
        temp_dir.mkdir()
        return str(temp_dir)

    monkeypatch.setattr(job_manager.tempfile, "mkdtemp", create_temp_dir)
    yield root
    shutil.rmtree(root, ignore_errors=True)


def add_job(
    sessions,
    *,
    job_status=ProcessingStatus.PENDING,
    video_status=ProcessingStatus.PENDING,
    retry_count=0,
):
    video_id = str(uuid.uuid4())
    job_id = str(uuid.uuid4())
    with sessions() as db:
        video = Video(
            id=video_id,
            youtube_id=uuid.uuid4().hex[:11],
            title="Isolated test video",
            status=video_status,
            model_used="tiny",
        )
        job = ProcessingJob(
            id=job_id,
            video_id=video_id,
            status=job_status,
            retry_count=retry_count,
            progress=0.6,
            current_step="Previous step",
            error_message="Previous error",
        )
        db.add_all([video, job])
        if db.query(AppSetting).filter_by(key="download_dir").first() is None:
            db.add(AppSetting(key="download_dir", value="isolated-downloads"))
        db.commit()
    return video_id, job_id


@pytest.mark.asyncio
async def test_cancel_registration_and_active_job_waiting(job_db):
    task = asyncio.current_task()
    job_manager.register_active_job("active", task)

    assert job_manager.get_active_job_count() == 1
    assert await job_manager.wait_for_active_jobs(timeout=0) is False
    assert job_manager.cancel_job("unknown") is True
    assert job_manager._is_cancelled("unknown") is True

    job_manager.unregister_active_job("active")
    job_manager.unregister_active_job("missing")
    assert job_manager.get_active_job_count() == 0
    assert await job_manager.wait_for_active_jobs(timeout=0) is True


def test_update_job_clamps_progress_and_updates_video_state(job_db):
    video_id, job_id = add_job(job_db)

    job_manager._update_job(
        job_id,
        status=ProcessingStatus.TRANSCRIBING,
        progress=1.5,
        step="Transcribing",
        error="",
    )
    job_manager._update_job(job_id, progress=-0.5)
    job_manager._update_job("missing", status=ProcessingStatus.FAILED)

    with job_db() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        video = db.query(Video).filter_by(id=video_id).one()
        assert job.status is ProcessingStatus.TRANSCRIBING
        assert job.progress == 0.0
        assert job.current_step == "Transcribing"
        assert job.error_message == ""
        assert video.status is ProcessingStatus.TRANSCRIBING


def test_recovery_requeues_only_jobs_with_interrupted_videos(job_db):
    recover_video_id, recover_job_id = add_job(
        job_db,
        job_status=ProcessingStatus.TRANSCRIBING,
        video_status=ProcessingStatus.PROCESSING,
        retry_count=2,
    )
    completed_video_id, completed_job_id = add_job(
        job_db,
        job_status=ProcessingStatus.PROCESSING,
        video_status=ProcessingStatus.COMPLETED,
    )
    failed_video_id, failed_job_id = add_job(
        job_db,
        job_status=ProcessingStatus.FAILED,
        video_status=ProcessingStatus.FAILED,
    )

    assert job_manager.recover_interrupted_jobs() == [recover_job_id]
    with job_db() as db:
        recovered_job = db.query(ProcessingJob).filter_by(id=recover_job_id).one()
        recovered_video = db.query(Video).filter_by(id=recover_video_id).one()
        assert recovered_job.status is ProcessingStatus.PENDING
        assert recovered_job.progress == 0
        assert recovered_job.current_step == "Recovery: re-queued after restart"
        assert recovered_job.error_message is None
        assert recovered_job.retry_count == 3
        assert recovered_video.status is ProcessingStatus.PENDING

        assert (
            db.query(ProcessingJob).filter_by(id=completed_job_id).one().status
            is ProcessingStatus.PROCESSING
        )
        assert db.query(Video).filter_by(id=completed_video_id).one().status is (
            ProcessingStatus.COMPLETED
        )
        assert db.query(ProcessingJob).filter_by(id=failed_job_id).one().status is (
            ProcessingStatus.FAILED
        )
        assert db.query(Video).filter_by(id=failed_video_id).one().status is (
            ProcessingStatus.FAILED
        )


def test_resource_quota_timeout_and_memory_branches(monkeypatch):
    quota = job_manager.ResourceQuota(timeout_seconds=1, max_memory_mb=256)
    monkeypatch.setattr(job_manager.time, "monotonic", lambda: 12.0)
    monkeypatch.setattr(job_manager, "check_memory_available", lambda _required: pytest.fail())
    assert job_manager.check_resource_quotas("job", quota, start_time=10.0) == (
        False,
        "Job exceeded maximum runtime of 1 seconds",
    )

    monkeypatch.setattr(job_manager.time, "monotonic", lambda: 10.0)
    monkeypatch.setattr(
        job_manager, "check_memory_available", lambda _required: (False, 128.0, 0.0)
    )
    assert job_manager.check_resource_quotas("job", quota, start_time=10.0) == (
        False,
        "Insufficient memory: 128 MB available, 256 MB required",
    )

    monkeypatch.setattr(
        job_manager, "check_memory_available", lambda _required: (True, 512.0, 20.0)
    )
    assert job_manager.check_resource_quotas("job", quota, start_time=10.0) == (True, None)


def test_job_temp_directory_and_explicit_cleanup(job_db, job_temp_root):
    with pytest.raises(RuntimeError, match="test failure"):
        with job_manager.job_temp_directory("context-job") as temp_dir:
            assert temp_dir.exists()
            assert job_manager._temp_dirs["context-job"] == temp_dir
            raise RuntimeError("test failure")

    assert not temp_dir.exists()
    assert "context-job" not in job_manager._temp_dirs

    orphan = job_temp_root / "orphan"
    orphan.mkdir()
    (orphan / "chunk").write_text("chunk")
    job_manager._temp_dirs["orphan-job"] = orphan
    job_manager.cleanup_job_temp_dir("orphan-job")
    assert not orphan.exists()
    assert "orphan-job" not in job_manager._temp_dirs
    job_manager.cleanup_job_temp_dir("untracked-job")


@pytest.mark.asyncio
async def test_cancelled_before_start_updates_job_and_unregisters(job_db):
    video_id, job_id = add_job(job_db)
    job_manager.cancel_job(job_id)

    await job_manager.start_transcription_job(job_id, "ignored", None, None)

    with job_db() as db:
        assert db.query(ProcessingJob).filter_by(id=job_id).one().status is (
            ProcessingStatus.CANCELLED
        )
        assert db.query(Video).filter_by(id=video_id).one().status is ProcessingStatus.CANCELLED
    assert not job_manager._is_cancelled(job_id)
    assert job_manager.get_active_job_count() == 0


def configure_successful_pipeline(monkeypatch, job_temp_root, expected_device="cpu"):
    monkeypatch.setattr(
        job_manager.ResourceQuota,
        "from_settings",
        classmethod(lambda cls: job_manager.ResourceQuota(max_memory_mb=1024, max_disk_mb=64)),
    )
    monkeypatch.setattr(job_manager, "check_disk_space", lambda _path: (True, 10.0))
    monkeypatch.setattr(job_manager, "estimate_model_memory", lambda _model, _device: 128)
    monkeypatch.setattr(job_manager, "check_memory_available", lambda _required: (True, 2048, 10))
    monkeypatch.setattr(job_manager, "estimate_chunk_disk_usage", lambda _path: 1024)

    def create_temp_dir(prefix):
        temp_dir = job_temp_root / f"{prefix}{uuid.uuid4().hex}"
        temp_dir.mkdir()
        return str(temp_dir)

    monkeypatch.setattr(job_manager.tempfile, "mkdtemp", create_temp_dir)

    async def download(_url, _destination, progress):
        progress(0.5)
        return Path("isolated-audio.mp3")

    def split(_audio, temp_dir):
        return [(temp_dir / "chunk.mp3", 0.0)]

    def transcribe(chunks, model, device, progress, memory_check):
        assert len(chunks) == 1
        assert model == "tiny"
        assert device == expected_device
        memory_check()
        progress(0.5)
        return [
            SimpleNamespace(
                segment_index=0,
                start=0.0,
                end=2.0,
                text="replacement transcript",
                confidence=0.95,
                language="en",
            )
        ]

    monkeypatch.setattr(job_manager, "download_audio", download)
    monkeypatch.setattr(job_manager, "split_audio_into_chunks", split)
    monkeypatch.setattr(job_manager, "transcribe_full_audio", transcribe)
    monkeypatch.setattr(job_manager, "_index_video_in_worker", lambda _video_id: 1)


@pytest.mark.asyncio
async def test_transcription_success_replaces_segments_and_cleans_up(
    job_db, job_temp_root, monkeypatch
):
    video_id, job_id = add_job(job_db)
    with job_db() as db:
        db.add(
            TranscriptSegment(
                video_id=video_id,
                segment_index=0,
                start_seconds=0,
                end_seconds=1,
                text="stale transcript",
            )
        )
        db.commit()
    configure_successful_pipeline(monkeypatch, job_temp_root)

    await job_manager.start_transcription_job(job_id, "offline://test", None, "cpu")

    with job_db() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        video = db.query(Video).filter_by(id=video_id).one()
        segments = db.query(TranscriptSegment).filter_by(video_id=video_id).all()
        assert job.status is ProcessingStatus.COMPLETED
        assert job.progress == 1
        assert job.current_step == "Completed: 1 transcript segments indexed"
        assert video.status is ProcessingStatus.COMPLETED
        assert video.language == "en"
        assert video.completed_at is not None
        assert len(segments) == 1
        assert segments[0].text == "replacement transcript"
    assert not list(job_temp_root.iterdir())
    assert job_manager.get_active_job_count() == 0


@pytest.mark.asyncio
async def test_retry_resets_job_waits_and_runs_transcription_lifecycle(
    job_db, job_temp_root, monkeypatch
):
    video_id, job_id = add_job(
        job_db,
        job_status=ProcessingStatus.FAILED,
        video_status=ProcessingStatus.FAILED,
        retry_count=1,
    )
    configure_successful_pipeline(monkeypatch, job_temp_root, expected_device="auto")
    delays = []

    async def record_sleep(delay):
        delays.append(delay)

    monkeypatch.setattr(job_manager.asyncio, "sleep", record_sleep)

    await job_manager.retry_job(job_id)

    assert delays == [40]
    with job_db() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        video = db.query(Video).filter_by(id=video_id).one()
        assert job.retry_count == 2
        assert job.status is ProcessingStatus.COMPLETED
        assert job.error_message is None
        assert video.status is ProcessingStatus.COMPLETED
    assert not list(job_temp_root.iterdir())


@pytest.mark.asyncio
async def test_retry_moves_exhausted_job_to_dead_letter_queue(job_db, monkeypatch):
    video_id, job_id = add_job(
        job_db,
        job_status=ProcessingStatus.FAILED,
        video_status=ProcessingStatus.FAILED,
        retry_count=5,
    )

    async def unexpected_sleep(_delay):
        pytest.fail("dead-lettered jobs should not wait")

    monkeypatch.setattr(job_manager.asyncio, "sleep", unexpected_sleep)
    await job_manager.retry_job(job_id)

    with job_db() as db:
        job = db.query(ProcessingJob).filter_by(id=job_id).one()
        video = db.query(Video).filter_by(id=video_id).one()
        assert job.status is ProcessingStatus.FAILED
        assert job.current_step == "Dead-letter queue"
        assert job.error_message == ("Maximum retries (5) exceeded. Moved to dead-letter queue.")
        assert video.status is ProcessingStatus.FAILED
