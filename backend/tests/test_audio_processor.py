from pathlib import Path
from unittest.mock import patch

from services.audio_processor import CHUNK_DURATION, split_audio_into_chunks


def test_chunk_count_and_global_offsets(tmp_path):
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        Path(command[-1]).write_bytes(b"fake audio chunk")
        return None

    with patch("services.audio_processor.get_audio_duration", return_value=1500.0), patch(
        "services.audio_processor.subprocess.run", side_effect=fake_run
    ):
        chunks = split_audio_into_chunks(tmp_path / "input.mp3", tmp_path / "chunks")

    assert len(chunks) == 3
    assert [offset for _path, offset in chunks] == [0.0, 600.0, 1200.0]
    assert all(path.exists() for path, _offset in chunks)
    assert len(calls) == 3
    assert CHUNK_DURATION == 600


def test_invalid_chunk_duration_rejected(tmp_path):
    with patch("services.audio_processor.get_audio_duration", return_value=10.0):
        try:
            split_audio_into_chunks(tmp_path / "input.mp3", tmp_path / "chunks", chunk_duration=10)
        except ValueError as exc:
            assert "at least 30" in str(exc)
        else:
            raise AssertionError("Expected ValueError")
