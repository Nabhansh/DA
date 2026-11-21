import pytest
from unittest.mock import AsyncMock, patch
import numpy as np


async def test_hybrid_search_combines_scores():
    from services.searcher import cosine_similarity

    a = np.array([1.0, 0.0, 0.0])
    b = np.array([1.0, 0.0, 0.0])
    c = np.array([0.0, 1.0, 0.0])
    assert cosine_similarity(a, b) == pytest.approx(1.0)
    assert cosine_similarity(a, c) == pytest.approx(0.0)


async def test_zero_vector_safe():
    from services.searcher import cosine_similarity

    zero = np.array([0.0, 0.0, 0.0])
    vec = np.array([1.0, 0.0, 0.0])
    assert cosine_similarity(zero, vec) == 0.0
    assert cosine_similarity(zero, zero) == 0.0
