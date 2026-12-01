"""Hybrid transcript search with FTS5/LIKE keyword fallback and semantic vectors."""

import sqlite3

import numpy as np
from config import get_logger
from database import DB_PATH
from models import TranscriptSegment, Video
from sqlalchemy.orm import Session

from services.indexer import get_embed_model

log = get_logger(__name__)


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    denominator = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denominator == 0:
        return 0.0
    return float(np.dot(a, b) / denominator)


def _keyword_rows(query: str, video_id: str | None, limit: int) -> dict:
    rows = {}
    with sqlite3.connect(DB_PATH) as conn:
        try:
            sql = "SELECT segment_id, bm25(fts_segments) FROM fts_segments WHERE text MATCH ?"
            params: list = [query]
            if video_id:
                sql += " AND video_id = ?"
                params.append(video_id)
            sql += " ORDER BY bm25(fts_segments) LIMIT ?"
            params.append(max(limit * 5, 50))
            for segment_id, score in conn.execute(sql, params).fetchall():
                rows[segment_id] = 1.0 / (1.0 + abs(float(score)))
        except sqlite3.OperationalError:
            # FTS5 may be unavailable or query may contain unsupported syntax.
            like_sql = "SELECT id FROM transcript_segments WHERE COALESCE(edited_text, text) LIKE ?"
            params = [f"%{query}%"]
            if video_id:
                like_sql += " AND video_id = ?"
                params.append(video_id)
            like_sql += " LIMIT ?"
            params.append(max(limit * 5, 50))
            for (segment_id,) in conn.execute(like_sql, params).fetchall():
                rows[segment_id] = 1.0
    return rows


def _semantic_scores(query: str, video_id: str | None) -> dict[str, float]:
    scores: dict[str, float] = {}
    with sqlite3.connect(DB_PATH) as conn:
        sql = "SELECT segment_id, embedding FROM segment_embeddings"
        params = []
        if video_id:
            sql += " WHERE video_id = ?"
            params.append(video_id)
        embeddings = conn.execute(sql, params).fetchall()
    if not embeddings:
        return scores
    try:
        model = get_embed_model()
        query_embedding = np.asarray(list(model.embed([f"query: {query}"]))[0], dtype=np.float32)
        for segment_id, raw_embedding in embeddings:
            vector = np.frombuffer(raw_embedding, dtype=np.float32)
            if vector.shape == query_embedding.shape:
                scores[segment_id] = max(0.0, cosine_similarity(query_embedding, vector))
    except Exception:
        log.exception("Semantic search failed; keyword results remain available")
    return scores


async def hybrid_search(
    query: str,
    db: Session,
    video_id: str | None = None,
    language: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list:
    query = query.strip()
    keyword = _keyword_rows(query, video_id, limit + offset)
    semantic = _semantic_scores(query, video_id)
    ids = set(keyword) | set(semantic)
    if not ids:
        return []

    max_keyword = max(keyword.values(), default=1.0) or 1.0
    max_semantic = max(semantic.values(), default=1.0) or 1.0
    ranked = []
    for segment_id in ids:
        keyword_score = keyword.get(segment_id, 0.0) / max_keyword
        semantic_score = semantic.get(segment_id, 0.0) / max_semantic
        score = 0.4 * keyword_score + 0.6 * semantic_score if semantic else keyword_score
        ranked.append((segment_id, score))
    ranked.sort(key=lambda item: item[1], reverse=True)

    results = []
    for segment_id, score in ranked:
        segment = db.query(TranscriptSegment).filter_by(id=segment_id).first()
        if segment is None:
            continue
        video = db.query(Video).filter_by(id=segment.video_id).first()
        if video is None or (language and video.language != language):
            continue
        results.append(
            {
                "segment_id": segment.id,
                "video_id": video.id,
                "video_title": video.title,
                "youtube_id": video.youtube_id,
                "thumbnail": video.thumbnail_url,
                "text": segment.edited_text or segment.text,
                "start_seconds": segment.start_seconds,
                "end_seconds": segment.end_seconds,
                "score": round(float(score), 4),
                "youtube_url": f"https://www.youtube.com/watch?v={video.youtube_id}&t={int(segment.start_seconds)}s",
            }
        )
        if len(results) >= limit + offset:
            break
    return results[offset : offset + limit]
