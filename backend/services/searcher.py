import sqlite3, numpy as np, logging
from sqlalchemy.orm import Session
from models import TranscriptSegment, Video
from services.indexer import get_embed_model
from database import DB_PATH
from typing import Optional

log = logging.getLogger(__name__)


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    if np.linalg.norm(a) == 0 or np.linalg.norm(b) == 0:
        return 0.0
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))


async def hybrid_search(
    query: str,
    db: Session,
    video_id: Optional[str] = None,
    language: Optional[str] = None,
    limit: int = 20,
) -> list:
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # --- FTS5 keyword search ---
    video_filter = f"AND video_id = '{video_id}'" if video_id else ""
    cur.execute(
        f"""
        SELECT segment_id, video_id, bm25(fts_segments) AS score, text
        FROM fts_segments
        WHERE text MATCH ?
        {video_filter}
        ORDER BY score
        LIMIT 50
    """,
        (query,),
    )
    fts_rows = {
        row[0]: {
            "segment_id": row[0],
            "video_id": row[1],
            "fts_score": abs(row[2]),
            "text": row[3],
        }
        for row in cur.fetchall()
    }

    # --- Semantic search ---
    model = get_embed_model()
    q_emb = np.array(list(model.embed([query]))[0], dtype=np.float32)

    sem_filter = f"WHERE video_id = '{video_id}'" if video_id else ""
    cur.execute(
        f"SELECT segment_id, video_id, embedding FROM segment_embeddings {sem_filter}"
    )
    sem_scores: dict[str, float] = {}
    for seg_id, _, blob in cur.fetchall():
        emb = np.frombuffer(blob, dtype=np.float32)
        sem_scores[seg_id] = cosine_similarity(q_emb, emb)

    conn.close()

    # --- Hybrid ranking: normalize + combine ---
    all_ids = set(fts_rows.keys()) | set(sem_scores.keys())
    max_fts = max((v["fts_score"] for v in fts_rows.values()), default=1) or 1
    max_sem = max(sem_scores.values(), default=1) or 1

    scored = []
    for sid in all_ids:
        fts_norm = fts_rows.get(sid, {}).get("fts_score", 0) / max_fts
        sem_norm = sem_scores.get(sid, 0) / max_sem
        hybrid = 0.4 * fts_norm + 0.6 * sem_norm  # semantic weight higher
        scored.append((sid, hybrid))
    scored.sort(key=lambda x: x[1], reverse=True)
    top_ids = [s[0] for s in scored[:limit]]

    # Enrich results from DB
    results = []
    for seg_id, score in scored[:limit]:
        seg = db.query(TranscriptSegment).filter_by(id=seg_id).first()
        if not seg:
            continue
        video = db.query(Video).filter_by(id=seg.video_id).first()
        if not video:
            continue
        if language and video.language != language:
            continue
        results.append(
            {
                "segment_id": seg_id,
                "video_id": seg.video_id,
                "video_title": video.title,
                "youtube_id": video.youtube_id,
                "thumbnail": video.thumbnail_url,
                "text": seg.edited_text or seg.text,
                "start_seconds": seg.start_seconds,
                "end_seconds": seg.end_seconds,
                "score": round(score, 4),
                "youtube_url": f"https://www.youtube.com/watch?v={video.youtube_id}&t={int(seg.start_seconds)}s",
            }
        )
    return results
