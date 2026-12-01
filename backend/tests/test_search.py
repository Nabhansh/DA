import numpy as np
import pytest

from services.searcher import cosine_similarity


def test_cosine_similarity():
    assert cosine_similarity(np.array([1.0, 0.0]), np.array([1.0, 0.0])) == pytest.approx(1.0)
    assert cosine_similarity(np.array([1.0, 0.0]), np.array([0.0, 1.0])) == pytest.approx(0.0)


def test_zero_vector_is_safe():
    zero = np.array([0.0, 0.0])
    vector = np.array([1.0, 0.0])
    assert cosine_similarity(zero, vector) == 0.0
    assert cosine_similarity(zero, zero) == 0.0
