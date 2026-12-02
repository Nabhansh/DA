from pathlib import Path
from unittest.mock import patch

import pytest
from services import audio_processor
from services.audio_processor import CHUNK_DURATION, split_audio_into_chunks


def test_chunk_count_and_global_offsets(tmp_path):
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        Path(command[-1]).write_bytes(b"fake audio chunk")

    with (
        patch("services.audio_processor.get_audio_duration", return_value=1500.0),
        patch("services.audio_processor.subprocess.run", side_effect=fake_run),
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


def test_audio_duration_requires_ffmpeg_and_valid_probe_output(tmp_path):
    with patch("services.audio_processor.check_ffmpeg", return_value=False):
        with pytest.raises(RuntimeError, match="FFmpeg and FFprobe are required"):
            audio_processor.get_audio_duration(tmp_path / "audio.wav")

    completed = type("Result", (), {"stdout": '{"format": {"duration": "12.5"}}'})()
    with (
        patch("services.audio_processor.check_ffmpeg", return_value=True),
        patch("services.audio_processor.subprocess.run", return_value=completed) as run,
    ):
        assert audio_processor.get_audio_duration(tmp_path / "audio.wav") == 12.5
        assert run.call_args.kwargs["check"] is True

    completed.stdout = '{"format": {"duration": "0"}}'
    with (
        patch("services.audio_processor.check_ffmpeg", return_value=True),
        patch("services.audio_processor.subprocess.run", return_value=completed),
        pytest.raises(ValueError, match="Could not determine audio duration"),
    ):
        audio_processor.get_audio_duration(tmp_path / "audio.wav")


def test_chunk_output_must_exist_and_temporary_directory_always_cleans(tmp_path):
    with (
        patch("services.audio_processor.get_audio_duration", return_value=30.0),
        patch("services.audio_processor.subprocess.run"),
        pytest.raises(RuntimeError, match="did not create audio chunk"),
    ):
        split_audio_into_chunks(tmp_path / "input.mp3", tmp_path / "chunks")

    with pytest.raises(RuntimeError, match="failure"):
        with audio_processor.temporary_chunk_directory(tmp_path) as directory:
            assert directory.exists()
            raise RuntimeError("failure")
    assert not directory.exists()


def test_audio_size_estimators_and_chunk_cleanup(tmp_path):
    assert audio_processor.estimate_audio_size(10) == 240_000
    with (
        patch("services.audio_processor.get_audio_duration", return_value=601.0),
    ):
        assert audio_processor.estimate_chunk_disk_usage(tmp_path / "audio.wav") == 2 * (
            256_000 // 8 * CHUNK_DURATION
        )

    chunk = tmp_path / "chunk.wav"
    chunk.touch()
    audio_processor.cleanup_chunks([chunk, tmp_path / "missing.wav"])
    assert not chunk.exists()


def test_chunk_cleanup_logs_filesystem_errors(tmp_path, monkeypatch):
    chunk = tmp_path / "cannot-delete.wav"
    chunk.touch()

    def fail_unlink(self, missing_ok=False):
        raise OSError("permission denied")

    monkeypatch.setattr(Path, "unlink", fail_unlink)
    with patch("services.audio_processor.log.warning") as warning:
        audio_processor.cleanup_chunks([chunk])
    warning.assert_called_once()
