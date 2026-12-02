import sqlite3

import numpy as np
import pytest
import services.indexer as indexer
import services.searcher as searcher
from database import Base
from models import ProcessingStatus, TranscriptSegment, Video
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker


class FakeEmbeddingModel:
    def __init__(self, vector=None, error=None):
        self.vector = np.asarray(vector or [1.0, 0.0], dtype=np.float32)
        self.error = error

    def embed(self, _texts):
        if self.error:
            raise self.error
        return iter([self.vector])


@pytest.fixture
def search_database(tmp_path, monkeypatch):
    database_path = tmp_path / "search.db"
    engine = create_engine(f"sqlite:///{database_path}")
    Base.metadata.create_all(engine)
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "CREATE VIRTUAL TABLE fts_segments USING fts5("
            "video_id UNINDEXED, segment_id UNINDEXED, text)"
        )
        connection.execute(
            "CREATE TABLE segment_embeddings ("
            "segment_id TEXT PRIMARY KEY, video_id TEXT, embedding BLOB)"
        )
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(searcher, "DB_PATH", str(database_path))
    monkeypatch.setattr(indexer, "DB_PATH", str(database_path))
    with session_factory() as session:
        videos = [
            Video(
                youtube_id=f"video{i:08d}",
                title=f"Video {i}",
                language=language,
                status=ProcessingStatus.COMPLETED,
            )
            for i, language in enumerate(("en", "fr"))
        ]
        session.add_all(videos)
        session.flush()
        segments = [
            TranscriptSegment(
                video_id=video.id,
                segment_index=0,
                start_seconds=2.5,
                end_seconds=8.0,
                text=text,
                confidence=0.9,
            )
            for video, text in zip(
                videos, ("climate policy details", "climate policy français"), strict=True
            )
        ]
        session.add_all(segments)
        session.commit()
        yield database_path, session_factory, videos, segments
    engine.dispose()


def test_indexer_persists_keyword_and_semantic_indexes(search_database, monkeypatch):
    path, session_factory, _videos, segments = search_database
    monkeypatch.setattr(indexer, "get_embed_model", lambda: FakeEmbeddingModel())

    with session_factory() as session:
        assert indexer.index_video_segments(segments[0].video_id, session) == 1

    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT text FROM fts_segments").fetchone()[0] == (
            "climate policy details"
        )
        stored = connection.execute("SELECT embedding FROM segment_embeddings").fetchone()[0]
        assert np.frombuffer(stored, dtype=np.float32).tolist() == [1.0, 0.0]


def test_configured_embedding_model_is_supported_by_fastembed():
    from fastembed import TextEmbedding

    supported_models = {model["model"] for model in TextEmbedding.list_supported_models()}
    assert indexer.EMBEDDING_MODEL_NAME in supported_models


def test_indexer_skips_semantic_model_when_disabled(search_database, monkeypatch):
    path, session_factory, _videos, segments = search_database
    monkeypatch.setattr(
        indexer,
        "get_embed_model",
        lambda: pytest.fail("semantic model should not be loaded"),
    )

    with session_factory() as session:
        assert (
            indexer.index_video_segments(segments[0].video_id, session, semantic_enabled=False) == 1
        )
    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT COUNT(*) FROM fts_segments").fetchone()[0] == 1
        assert connection.execute("SELECT COUNT(*) FROM segment_embeddings").fetchone()[0] == 0


def test_indexer_keeps_keyword_index_when_embeddings_fail(search_database, monkeypatch):
    path, session_factory, _videos, segments = search_database
    monkeypatch.setattr(
        indexer, "get_embed_model", lambda: FakeEmbeddingModel(error=RuntimeError("offline"))
    )

    with session_factory() as session:
        assert indexer.index_video_segments(segments[0].video_id, session) == 1
    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT COUNT(*) FROM fts_segments").fetchone()[0] == 1
        assert connection.execute("SELECT COUNT(*) FROM segment_embeddings").fetchone()[0] == 0


@pytest.mark.asyncio
async def test_hybrid_search_merges_keyword_semantic_and_language_filters(
    search_database, monkeypatch
):
    _path, session_factory, videos, segments = search_database
    monkeypatch.setattr(searcher, "get_embed_model", lambda: FakeEmbeddingModel())
    with sqlite3.connect(searcher.DB_PATH) as connection:
        connection.execute(
            "INSERT INTO fts_segments VALUES (?, ?, ?)",
            (videos[0].id, segments[0].id, "climate policy details"),
        )
        connection.execute(
            "INSERT INTO segment_embeddings VALUES (?, ?, ?)",
            (segments[1].id, videos[1].id, np.asarray([0.9, 0.1], dtype=np.float32).tobytes()),
        )

    with session_factory() as session:
        all_results = await searcher.hybrid_search(" climate policy ", session, limit=10)
        english = await searcher.hybrid_search(
            "climate", session, language="en", limit=10, offset=0
        )

    assert {item["video_id"] for item in all_results} == {video.id for video in videos}
    assert all_results[0]["text"].startswith("climate")
    assert all_results[0]["score"] >= all_results[1]["score"]
    assert len(english) == 1
    assert english[0]["youtube_url"].endswith("&t=2s")


@pytest.mark.asyncio
async def test_hybrid_search_uses_like_fallback_when_fts_is_unavailable(
    search_database, monkeypatch
):
    path, session_factory, videos, segments = search_database
    monkeypatch.setattr(searcher, "DB_PATH", str(path.parent / "without-fts.db"))
    with sqlite3.connect(searcher.DB_PATH) as connection:
        connection.execute(
            "CREATE TABLE transcript_segments ("
            "id TEXT PRIMARY KEY, video_id TEXT, text TEXT, edited_text TEXT)"
        )
        connection.execute(
            "CREATE TABLE segment_embeddings ("
            "segment_id TEXT PRIMARY KEY, video_id TEXT, embedding BLOB)"
        )
        connection.execute(
            "INSERT INTO transcript_segments VALUES (?, ?, ?, ?)",
            (segments[0].id, videos[0].id, "a rare phrase", None),
        )
    with session_factory() as session:
        results = await searcher.hybrid_search("rare phrase", session, limit=10)

    assert len(results) == 1
    assert results[0]["segment_id"] == segments[0].id


@pytest.mark.asyncio
async def test_semantic_search_ignores_bad_dimensions_and_model_errors(
    search_database, monkeypatch
):
    path, _session_factory, videos, segments = search_database
    with sqlite3.connect(path) as connection:
        connection.execute(
            "INSERT INTO segment_embeddings VALUES (?, ?, ?)",
            (segments[0].id, videos[0].id, np.asarray([1.0], dtype=np.float32).tobytes()),
        )
    monkeypatch.setattr(searcher, "get_embed_model", lambda: FakeEmbeddingModel([1.0, 0.0]))
    assert searcher._semantic_scores("query", videos[0].id) == {}
    monkeypatch.setattr(
        searcher, "get_embed_model", lambda: FakeEmbeddingModel(error=RuntimeError("unavailable"))
    )
    assert searcher._semantic_scores("query", videos[0].id) == {}
