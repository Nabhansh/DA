import sqlite3, os
from database import engine, DB_PATH
from models import Base


def run_migrations():
    Base.metadata.create_all(bind=engine)
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.executescript("""
        CREATE VIRTUAL TABLE IF NOT EXISTS fts_segments
        USING fts5(
            video_id UNINDEXED,
            segment_id UNINDEXED,
            text,
            tokenize='porter unicode61'
        );
        CREATE TABLE IF NOT EXISTS segment_embeddings (
            segment_id TEXT PRIMARY KEY,
            video_id TEXT NOT NULL,
            embedding BLOB NOT NULL
        );
    """)
    conn.commit()
    conn.close()
    print("Database migrations complete.")


if __name__ == "__main__":
    run_migrations()
