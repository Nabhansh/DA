import sqlite3

import pytest
import sqlalchemy
from database import backup_database, restore_database
from services.downloader import extract_youtube_id, validate_youtube_url


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://youtu.be/dQw4w9WgXcQ", True),
        ("https://youtube.com/embed/dQw4w9WgXcQ", True),
        ("https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ", True),
        ("https://www.youtube.com/shorts/dQw4w9WgXcQ", True),
        ("https://www.youtube.com/live/dQw4w9WgXcQ", True),
        ("https://www.google.com/watch?v=dQw4w9WgXcQ", False),
        ("https://youtube.com.example.com/watch?v=dQw4w9WgXcQ", False),
        ("not-a-url", False),
        ("", False),
    ],
)
def test_validate_youtube_url(url, expected):
    assert validate_youtube_url(url) is expected


def test_extract_youtube_id():
    assert extract_youtube_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.youtube.com/shorts/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.google.com") is None


def test_database_backup_restore_round_trip(tmp_path, monkeypatch):
    import database

    source_path = tmp_path / "source.db"
    backup_path = tmp_path / "backup.db"
    restored_path = tmp_path / "restored.db"
    with sqlite3.connect(source_path) as conn:
        conn.execute("CREATE TABLE backup_check (value TEXT)")
        conn.execute("INSERT INTO backup_check VALUES ('preserved')")

    monkeypatch.setattr(database, "DB_PATH", str(source_path))
    backup_database(backup_path)
    disposable_engine = sqlalchemy.create_engine(f"sqlite:///{restored_path}")
    monkeypatch.setattr(database, "DB_PATH", str(restored_path))
    monkeypatch.setattr(database, "_engine_ref", disposable_engine)
    monkeypatch.setattr(
        database, "_session_local_ref", database.sessionmaker(bind=disposable_engine)
    )
    restore_database(backup_path)
    assert database.check_database_integrity() == (True, [])

    with sqlite3.connect(restored_path) as conn:
        assert conn.execute("SELECT value FROM backup_check").fetchone() == ("preserved",)
