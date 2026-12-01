"""SQLite database configuration for Video Search Studio."""

import os
import shutil
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("VSS_DATA_DIR", str(BACKEND_DIR / "data"))).expanduser().resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = str(DATA_DIR / "video_search.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False, "timeout": 30},
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
Base = declarative_base()


def get_db():
    """Yield a request-scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def configure_sqlite_pragmas(dbapi_connection, _connection_record):
    """Configure SQLite for better performance and reliability."""
    cursor = dbapi_connection.cursor()
    # WAL mode for better concurrency
    cursor.execute("PRAGMA journal_mode=WAL")
    # Synchronous NORMAL is safe with WAL and much faster
    cursor.execute("PRAGMA synchronous=NORMAL")
    # 64MB cache
    cursor.execute("PRAGMA cache_size=-65536")
    # Memory-mapped I/O for faster reads
    cursor.execute("PRAGMA mmap_size=268435456")
    # Store temp tables in memory
    cursor.execute("PRAGMA temp_store=MEMORY")
    # Foreign key enforcement
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


# Attach pragma configuration to engine
event.listen(engine, "connect", configure_sqlite_pragmas)


@contextmanager
def transaction(db):
    """Context manager for explicit transaction handling with rollback on error."""
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise


def get_db_connection():
    """Get a raw SQLite connection for direct operations (e.g., FTS, embeddings)."""
    return sqlite3.connect(DB_PATH)


def backup_database(backup_path: str | Path) -> None:
    """Create a consistent backup of the SQLite database using the backup API."""
    backup_path = Path(backup_path).expanduser().resolve()
    backup_path.parent.mkdir(parents=True, exist_ok=True)

    with sqlite3.connect(DB_PATH) as source:
        with sqlite3.connect(backup_path) as dest:
            source.backup(dest)


# Global references for restore_database
_engine_ref = engine
_session_local_ref = SessionLocal


def restore_database(backup_path: str | Path) -> None:
    """Restore database from a backup file."""
    global _engine_ref, _session_local_ref
    backup_path = Path(backup_path).expanduser().resolve()
    if not backup_path.exists():
        raise FileNotFoundError(f"Backup file not found: {backup_path}")

    # Close all existing connections
    _engine_ref.dispose()

    # Replace the database file
    shutil.copy2(backup_path, DB_PATH)

    # Recreate engine with new database
    _engine_ref = create_engine(
        f"sqlite:///{DB_PATH}",
        connect_args={"check_same_thread": False, "timeout": 30},
        pool_pre_ping=True,
    )
    event.listen(_engine_ref, "connect", configure_sqlite_pragmas)
    _session_local_ref = sessionmaker(
        bind=_engine_ref, autoflush=False, autocommit=False, expire_on_commit=False
    )

    # Update module-level references
    import sys

    this_module = sys.modules[__name__]
    this_module.engine = _engine_ref  # type: ignore[attr-defined]
    this_module.SessionLocal = _session_local_ref  # type: ignore[attr-defined]


def vacuum_database() -> None:
    """Run VACUUM to reclaim space and defragment the database."""
    with engine.connect() as conn:
        conn.execute(text("VACUUM"))
        conn.commit()


def get_database_stats() -> dict:
    """Get database statistics for monitoring."""
    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.cursor()
        stats = {}

        # Page info
        cursor.execute("PRAGMA page_count")
        stats["page_count"] = cursor.fetchone()[0]
        cursor.execute("PRAGMA page_size")
        stats["page_size"] = cursor.fetchone()[0]
        stats["size_bytes"] = stats["page_count"] * stats["page_size"]

        # Table row counts
        tables = [
            "videos",
            "transcript_segments",
            "processing_jobs",
            "app_settings",
            "segment_embeddings",
        ]
        for table in tables:
            try:
                # Table names are from a hardcoded list, not user input
                cursor.execute(f"SELECT COUNT(*) FROM {table}")  # nosec B608
                stats[f"{table}_count"] = cursor.fetchone()[0]
            except sqlite3.Error:
                stats[f"{table}_count"] = 0

        # FTS5 status
        try:
            cursor.execute("SELECT COUNT(*) FROM fts_segments")
            stats["fts_segments_count"] = cursor.fetchone()[0]
        except sqlite3.Error:
            stats["fts_segments_count"] = 0

        # Journal mode
        cursor.execute("PRAGMA journal_mode")
        stats["journal_mode"] = cursor.fetchone()[0]

        return stats


def check_database_integrity() -> tuple[bool, list[str]]:
    """Run SQLite integrity check and return (is_healthy, issues)."""
    issues = []
    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.cursor()
        cursor.execute("PRAGMA integrity_check")
        result = cursor.fetchone()[0]
        if result != "ok":
            issues.append(f"Integrity check failed: {result}")

        cursor.execute("PRAGMA foreign_key_check")
        fk_issues = cursor.fetchall()
        if fk_issues:
            issues.append(f"Foreign key violations: {fk_issues}")

    return len(issues) == 0, issues
