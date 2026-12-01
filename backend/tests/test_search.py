import numpy as np
import pytest
from routers import search as search_router
from services.searcher import cosine_similarity


def test_cosine_similarity():
    assert cosine_similarity(np.array([1.0, 0.0]), np.array([1.0, 0.0])) == pytest.approx(1.0)
    assert cosine_similarity(np.array([1.0, 0.0]), np.array([0.0, 1.0])) == pytest.approx(0.0)


def test_zero_vector_is_safe():
    zero = np.array([0.0, 0.0])
    vector = np.array([1.0, 0.0])
    assert cosine_similarity(zero, vector) == 0.0
    assert cosine_similarity(zero, zero) == 0.0


@pytest.mark.asyncio
async def test_search_forwards_filters_and_pagination_without_reordering_ranked_results(
    monkeypatch,
):
    ranked = [
        {"segment_id": "top", "score": 0.98},
        {"segment_id": "next", "score": 0.76},
    ]
    observed = {}

    async def fake_hybrid_search(query, db, **kwargs):
        observed.update(query=query, db=db, **kwargs)
        return ranked

    monkeypatch.setattr(search_router, "hybrid_search", fake_hybrid_search)
    session = object()

    response = await search_router.search(
        q="climate policy",
        video_id="video-filter",
        language="en",
        limit=10,
        offset=20,
        db=session,
    )

    assert observed == {
        "query": "climate policy",
        "db": session,
        "video_id": "video-filter",
        "language": "en",
        "limit": 10,
        "offset": 20,
    }
    assert response["results"] == ranked
    assert response["results"][0]["score"] > response["results"][1]["score"]
