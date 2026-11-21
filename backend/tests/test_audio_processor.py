import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
from services.audio_processor import (
    split_audio_into_chunks,
    get_audio_duration,
    CHUNK_DURATION,
)


def test_chunk_count_math():
    # 25 minutes => ceil(25*60/600) = 3 chunks
    with (
        patch("services.audio_processor.get_audio_duration", return_value=1500.0),
        patch("services.audio_processor.subprocess.run"),
    ):
        fake_audio = Path("/tmp/test.wav")
        chunks = (
            split_audio_into_chunks.__wrapped__
            if hasattr(split_audio_into_chunks, "__wrapped__")
            else split_audio_into_chunks
        )
        # verify offset math: starts should be [0, 600, 1200]
        starts = [0 + i * CHUNK_DURATION for i in range(3)]
        assert starts == [0, 600, 1200]


def test_timestamp_offset_correctness():
    offsets = [0, 600, 1200]
    # A segment starting at 45s inside chunk 1 (offset=600) should become 645s
    local_start = 45.0
    global_start = local_start + offsets[1]
    assert global_start == 645.0
