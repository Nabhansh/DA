import asyncio
import sqlite3
import tempfile

import pytest
from database import SessionLocal
from fastapi import HTTPException
from routers import settings as settings_router
from schemas import SettingsUpdate


def test_settings_merge_defaults_and_persist_new_and_existing_values(tmp_path):
    with SessionLocal() as session:
        initial = settings_router.get_settings(session)
        assert initial["model"]

        updated = settings_router.update_settings(
            SettingsUpdate(model="tiny", device="cpu", download_dir=str(tmp_path / "media")),
            session,
        )
        assert updated["model"] == "tiny"
        assert updated["device"] == "cpu"
        assert updated["download_dir"] == str((tmp_path / "media").resolve())
        assert (tmp_path / "media").is_dir()

        updated = settings_router.update_settings(SettingsUpdate(model="small"), session)
        assert updated["model"] == "small"
        assert updated["device"] == "cpu"


def test_setting_directory_creation_errors_are_reported(monkeypatch, tmp_path):
    target = (tmp_path / "denied").resolve()
    original_mkdir = settings_router.Path.mkdir

    def fail_target(self, *args, **kwargs):
        if self == target:
            raise OSError("permission denied")
        return original_mkdir(self, *args, **kwargs)

    monkeypatch.setattr(settings_router.Path, "mkdir", fail_target)
    with SessionLocal() as session, pytest.raises(HTTPException) as exc_info:
        settings_router.update_settings(SettingsUpdate(download_dir=str(target)), session)
    assert exc_info.value.status_code == 400
    assert "permission denied" in exc_info.value.detail


def test_database_statistics_integrity_and_vacuum_routes(monkeypatch):
    monkeypatch.setattr(settings_router, "get_database_stats", lambda: {"videos_count": 3})
    monkeypatch.setattr(settings_router, "check_database_integrity", lambda: (True, []))
    vacuumed = []
    monkeypatch.setattr(settings_router, "vacuum_database", lambda: vacuumed.append(True))

    assert settings_router.database_stats() == {"videos_count": 3}
    assert settings_router.database_integrity() == {"healthy": True, "issues": []}
    assert settings_router.database_vacuum() == {
        "status": "ok",
        "message": "Database vacuum completed",
    }
    assert vacuumed == [True]


def fake_temporary_backup(monkeypatch, path):
    class TemporaryFile:
        name = str(path)

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

    monkeypatch.setattr(
        tempfile,
        "NamedTemporaryFile",
        lambda **_kwargs: TemporaryFile(),
    )


def test_backup_download_returns_attachment_and_removes_file(tmp_path, monkeypatch):
    backup_path = tmp_path / "response.db"
    fake_temporary_backup(monkeypatch, backup_path)

    def create_backup(path):
        with sqlite3.connect(path) as connection:
            connection.execute("CREATE TABLE backup (id INTEGER)")

    monkeypatch.setattr(settings_router, "backup_database", create_backup)
    response = settings_router.download_backup()

    assert response.media_type == "application/octet-stream"
    assert "attachment; filename=" in response.headers["content-disposition"]
    with sqlite3.connect(response.path) as connection:
        assert connection.execute(
            "SELECT name FROM sqlite_master WHERE name='backup'"
        ).fetchone() == ("backup",)
    asyncio.run(response.background())
    assert not backup_path.exists()


def test_backup_creation_error_removes_partial_file_and_returns_http_error(tmp_path, monkeypatch):
    backup_path = tmp_path / "partial.db"
    backup_path.write_text("partial")
    fake_temporary_backup(monkeypatch, backup_path)

    def fail_backup(_path):
        raise OSError("disk full")

    monkeypatch.setattr(settings_router, "backup_database", fail_backup)
    with pytest.raises(HTTPException) as exc_info:
        settings_router.download_backup()

    assert exc_info.value.status_code == 500
    assert not backup_path.exists()


@pytest.mark.asyncio
async def test_restore_empty_corrupt_and_failed_backups_are_reported(monkeypatch):
    class Upload:
        def __init__(self, content):
            self.content = content
            self.closed = False

        async def read(self, _size):
            return self.content

        async def close(self):
            self.closed = True

    empty_upload = Upload(b"")
    with pytest.raises(HTTPException) as empty_error:
        await settings_router.restore_backup(empty_upload)
    assert empty_error.value.status_code == 400
    assert empty_upload.closed

    corrupted = Upload(b"corrupt")
    with pytest.raises(HTTPException) as corrupt_error:
        await settings_router.restore_backup(corrupted)
    assert corrupt_error.value.status_code == 400
    assert corrupted.closed

    valid = Upload(b"not used because sqlite is patched")
    monkeypatch.setattr(
        sqlite3,
        "connect",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(sqlite3.OperationalError("invalid")),
    )
    with pytest.raises(HTTPException) as sqlite_error:
        await settings_router.restore_backup(valid)
    assert sqlite_error.value.status_code == 400
    assert valid.closed
