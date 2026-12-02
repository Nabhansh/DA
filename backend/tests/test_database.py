import sqlite3

import database
import pytest
from sqlalchemy import create_engine


class TrackingSession:
    def __init__(self):
        self.committed = 0
        self.rolled_back = 0
        self.closed = 0

    def commit(self):
        self.committed += 1

    def rollback(self):
        self.rolled_back += 1

    def close(self):
        self.closed += 1


def test_transaction_commits_or_rolls_back():
    session = TrackingSession()
    with database.transaction(session):
        pass
    assert session.committed == 1

    with pytest.raises(ValueError, match="abort"):
        with database.transaction(session):
            raise ValueError("abort")
    assert session.rolled_back == 1


def test_get_db_closes_request_session(monkeypatch):
    session = TrackingSession()
    monkeypatch.setattr(database, "SessionLocal", lambda: session)
    dependency = database.get_db()

    assert next(dependency) is session
    with pytest.raises(StopIteration):
        next(dependency)
    assert session.closed == 1


def test_sqlite_pragmas_enable_expected_connection_modes(tmp_path):
    connection = sqlite3.connect(tmp_path / "pragmas.db")
    database.configure_sqlite_pragmas(connection, None)

    assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    assert connection.execute("PRAGMA synchronous").fetchone()[0] == 1
    assert connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert connection.execute("PRAGMA temp_store").fetchone()[0] == 2
    connection.close()


def test_database_statistics_include_present_tables_and_missing_tables(tmp_path, monkeypatch):
    path = tmp_path / "stats.db"
    with sqlite3.connect(path) as connection:
        connection.execute("CREATE TABLE videos (id TEXT)")
        connection.execute("INSERT INTO videos VALUES ('v1')")
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute(
            "CREATE VIRTUAL TABLE fts_segments USING fts5(video_id, segment_id, text)"
        )
        connection.execute("INSERT INTO fts_segments VALUES ('v1', 's1', 'indexed words')")
    monkeypatch.setattr(database, "DB_PATH", str(path))

    stats = database.get_database_stats()

    assert stats["videos_count"] == 1
    assert stats["transcript_segments_count"] == 0
    assert stats["fts_segments_count"] == 1
    with sqlite3.connect(path) as connection:
        expected_journal_mode = connection.execute("PRAGMA journal_mode").fetchone()[0]
    assert stats["journal_mode"] == expected_journal_mode
    assert stats["size_bytes"] == stats["page_count"] * stats["page_size"]


def test_integrity_check_reports_foreign_key_violations(tmp_path, monkeypatch):
    path = tmp_path / "integrity.db"
    with sqlite3.connect(path) as connection:
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.execute("CREATE TABLE parent (id INTEGER PRIMARY KEY)")
        connection.execute("CREATE TABLE child (parent_id INTEGER REFERENCES parent(id))")
        connection.execute("INSERT INTO child VALUES (404)")
    monkeypatch.setattr(database, "DB_PATH", str(path))

    healthy, issues = database.check_database_integrity()

    assert not healthy
    assert issues == ["Foreign key violations: [('child', 1, 'parent', 0)]"]


def test_vacuum_uses_configured_engine(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'vacuum.db'}")
    monkeypatch.setattr(database, "engine", engine)
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE TABLE sample (value TEXT)")
    database.vacuum_database()
    engine.dispose()


def test_restore_rejects_missing_backup(tmp_path):
    with pytest.raises(FileNotFoundError, match="Backup file not found"):
        database.restore_database(tmp_path / "missing.db")
