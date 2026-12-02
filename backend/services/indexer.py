"""Persist FTS5 keyword indexes and optional FastEmbed semantic vectors."""

import sqlite3

import numpy as np
from config import get_logger
from database import DB_PATH
from models import TranscriptSegment
from sqlalchemy.orm import Session

log = get_logger(__name__)
_embed_model = None
EMBEDDING_MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


def get_embed_model():
    global _embed_model
    if _embed_model is None:
        from fastembed import TextEmbedding

        log.info("Loading multilingual MiniLM embedding model")
        _embed_model = TextEmbedding(model_name=EMBEDDING_MODEL_NAME)
    return _embed_model


def index_video_segments(video_id: str, db: Session, semantic_enabled: bool = True) -> int:
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("DELETE FROM segment_embeddings WHERE video_id = ?", (video_id,))
        try:
            conn.execute("DELETE FROM fts_segments WHERE video_id = ?", (video_id,))
            if segments:
                conn.executemany(
                    "INSERT INTO fts_segments (video_id, segment_id, text) VALUES (?, ?, ?)",
                    [
                        (video_id, segment.id, segment.edited_text or segment.text)
                        for segment in segments
                    ],
                )
        except sqlite3.OperationalError:
            log.warning("FTS5 is unavailable; keyword search will use LIKE")
        conn.commit()

    if segments and semantic_enabled:
        try:
            model = get_embed_model()
            texts = [segment.edited_text or segment.text for segment in segments]
            embeddings = list(model.embed(texts))
            with sqlite3.connect(DB_PATH) as conn:
                sql = (
                    "INSERT OR REPLACE INTO segment_embeddings "
                    "(segment_id, video_id, embedding) VALUES (?, ?, ?)"
                )
                conn.executemany(
                    sql,
                    [
                        (segment.id, video_id, np.asarray(embedding, dtype=np.float32).tobytes())
                        for segment, embedding in zip(segments, embeddings, strict=False)
                    ],
                )
                conn.commit()
        except Exception:
            # Keyword index is already safely persisted; don't discard a completed transcript.
            log.exception("Semantic embedding generation failed; keeping FTS keyword index")
    return len(segments)
