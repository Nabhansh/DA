"""Create relational tables and SQLite full-text/vector index tables."""
import sqlite3

from database import DB_PATH, engine
from models import Base


def run_migrations() -> None:
    Base.metadata.create_all(bind=engine)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            conn.execute(
                """CREATE VIRTUAL TABLE IF NOT EXISTS fts_segments USING fts5(
                    video_id UNINDEXED, segment_id UNINDEXED, text,
                    tokenize='porter unicode61'
                )"""
            )
        except sqlite3.OperationalError:
            # The app remains usable with LIKE-based keyword search when SQLite lacks FTS5.
            pass
        conn.execute(
            """CREATE TABLE IF NOT EXISTS segment_embeddings (
                segment_id TEXT PRIMARY KEY,
                video_id TEXT NOT NULL,
                embedding BLOB NOT NULL
            )"""
        )
        conn.execute("CREATE INDEX IF NOT EXISTS ix_embeddings_video ON segment_embeddings(video_id)")
        conn.commit()


if __name__ == "__main__":
    run_migrations()
    print("Database migrations complete.")
