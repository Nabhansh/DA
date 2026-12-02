import io
import sqlite3
from pathlib import Path

from alembic import command
from alembic.config import Config


def migration_config(database_path):
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_path}")
    config.output_buffer = io.StringIO()
    return config


def test_initial_migration_creates_and_drops_schema(tmp_path):
    database_path = tmp_path / "migration.db"
    config = migration_config(database_path)

    command.upgrade(config, "head")
    with sqlite3.connect(database_path) as connection:
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master")}
        assert {"videos", "processing_jobs", "transcript_segments", "app_settings"} <= tables
        assert "fts_segments" in tables
        assert connection.execute("SELECT version_num FROM alembic_version").fetchone() == (
            "6e2d124df0f0",
        )

    command.downgrade(config, "base")
    with sqlite3.connect(database_path) as connection:
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master")}
        assert "videos" not in tables
        assert "fts_segments" not in tables


def test_migration_generates_offline_sql():
    config = migration_config("offline.db")
    command.upgrade(config, "head", sql=True)
    sql = config.output_buffer.getvalue()

    assert "CREATE TABLE videos" in sql
    assert "CREATE VIRTUAL TABLE IF NOT EXISTS fts_segments" in sql
