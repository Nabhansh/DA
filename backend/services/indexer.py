import sqlite3, numpy as np, logging
from pathlib import Path
from sqlalchemy.orm import Session
from models import TranscriptSegment
from fastembed import TextEmbedding
from database import DB_PATH

log = logging.getLogger(__name__)
_embed_model: TextEmbedding | None = None


def get_embed_model() -> TextEmbedding:
    global _embed_model
    if _embed_model is None:
        log.info("Loading FastEmbed model (multilingual-e5-small)")
        _embed_model = TextEmbedding(model_name="intfloat/multilingual-e5-small")
    return _embed_model


async def index_video_segments(video_id: str, db: Session):
    segments = (
        db.query(TranscriptSegment)
        .filter_by(video_id=video_id)
        .order_by(TranscriptSegment.start_seconds)
        .all()
    )
    if not segments:
        return

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # Remove old FTS5 entries for this video
    cur.execute("DELETE FROM fts_segments WHERE video_id = ?", (video_id,))
    cur.execute("DELETE FROM segment_embeddings WHERE video_id = ?", (video_id,))

    texts = [seg.text for seg in segments]
    model = get_embed_model()
    embeddings = list(model.embed(texts))  # List[np.ndarray]

    for seg, embedding in zip(segments, embeddings):
        cur.execute(
            "INSERT INTO fts_segments (video_id, segment_id, text) VALUES (?, ?, ?)",
            (seg.video_id, seg.id, seg.text),
        )
        blob = np.array(embedding, dtype=np.float32).tobytes()
        cur.execute(
            "INSERT OR REPLACE INTO segment_embeddings (segment_id, video_id, embedding) VALUES (?, ?, ?)",
            (seg.id, seg.video_id, blob),
        )

    conn.commit()
    conn.close()
    log.info(f"Indexed {len(segments)} segments for video {video_id}")
