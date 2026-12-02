from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from services import transcriber as transcriber_module
from services.transcriber import WhisperTranscriber, transcribe_full_audio


class FakeWhisperModel:
    def __init__(self, *args, **kwargs):
        pass

    def transcribe(self, *_args, **_kwargs):
        info = SimpleNamespace(language="en", language_probability=0.99)
        segments = [
            SimpleNamespace(start=2.0, end=4.0, text=" hello world ", avg_logprob=-0.1),
            SimpleNamespace(start=5.0, end=6.0, text=" second segment ", avg_logprob=-0.2),
        ]
        return iter(segments), info


def test_transcriber_applies_global_offset():
    with patch("services.transcriber.WhisperModel", FakeWhisperModel):
        transcriber = WhisperTranscriber("tiny", "cpu")
        segments, language = transcriber.transcribe_chunk(Path("fake.wav"), 600.0, 1)

    assert language == "en"
    assert segments[0].text == "hello world"
    assert segments[0].start == 602.0
    assert segments[0].end == 604.0
    assert segments[0].language == "en"
    assert segments[0].segment_index == 100000


def test_full_transcription_reports_progress_and_sorts():
    progress = []
    with patch("services.transcriber.WhisperModel", FakeWhisperModel):
        segments = transcribe_full_audio(
            [(Path("a.wav"), 600.0), (Path("b.wav"), 0.0)],
            "tiny",
            "cpu",
            progress.append,
        )
    assert len(segments) == 4
    assert [segment.start for segment in segments] == [2.0, 5.0, 602.0, 605.0]
    assert progress == [0.5, 1.0]


def test_device_detection_and_memory_estimates(monkeypatch):
    monkeypatch.setattr(transcriber_module.ctranslate2, "get_cuda_device_count", lambda: 1)
    assert transcriber_module.detect_device() == ("cuda", "float16")
    assert transcriber_module.get_default_model() == "small"

    def cuda_failure():
        raise RuntimeError("driver unavailable")

    monkeypatch.setattr(transcriber_module.ctranslate2, "get_cuda_device_count", cuda_failure)
    assert transcriber_module.detect_device() == ("cpu", "int8")
    assert transcriber_module.get_default_model() == "base"

    monkeypatch.setattr(
        transcriber_module.psutil,
        "virtual_memory",
        lambda: SimpleNamespace(available=512 * 1024**2, percent=92.0),
    )
    assert transcriber_module.check_memory_available(1024) == (False, 512.0, 92.0)
    assert transcriber_module.estimate_model_memory("tiny", "cuda") == 450
    assert transcriber_module.estimate_model_memory("unknown", "unknown") == 1500


@pytest.mark.parametrize(
    "model,device,expected",
    [
        ("bad-model", "cpu", ValueError),
        ("base", "bad-device", ValueError),
        ("base", "cuda", RuntimeError),
    ],
)
def test_transcriber_rejects_unsupported_model_or_device(monkeypatch, model, device, expected):
    monkeypatch.setattr(transcriber_module.ctranslate2, "get_cuda_device_count", lambda: 0)
    with pytest.raises(expected):
        WhisperTranscriber(model, device)


def test_transcriber_selects_auto_device_and_warns_when_memory_is_low(monkeypatch):
    monkeypatch.setattr(transcriber_module, "detect_device", lambda: ("cpu", "int8"))
    monkeypatch.setattr(
        transcriber_module, "check_memory_available", lambda _required: (False, 1, 99)
    )
    with (
        patch("services.transcriber.WhisperModel", FakeWhisperModel),
        patch("services.transcriber.log.warning") as warning,
    ):
        model = WhisperTranscriber("tiny", "auto")
    assert model.device == "cpu"
    warning.assert_called_once()


def test_transcriber_skips_blank_segments_and_checks_memory_periodically():
    class ManySegments:
        def transcribe(self, *_args, **_kwargs):
            segments = [
                SimpleNamespace(start=i, end=i + 1, text=" ", avg_logprob=0.0)
                if i == 0
                else SimpleNamespace(start=i, end=i + 1, text=f" word {i} ", avg_logprob=-0.1)
                for i in range(12)
            ]
            return iter(segments), SimpleNamespace(language=None)

    with patch("services.transcriber.WhisperModel", return_value=ManySegments()):
        transcriber = WhisperTranscriber("tiny", "cpu")
        checked = []
        results, language = transcriber.transcribe_chunk(
            Path("fake.wav"), 1.25, 2, lambda: checked.append(True)
        )

    assert language is None
    assert len(results) == 11
    assert results[0].start == 2.25
    assert results[0].segment_index == 200001
    assert checked == [True]


def test_full_transcription_rejects_empty_chunks_and_reports_failed_chunks(monkeypatch):
    with pytest.raises(ValueError, match="No audio chunks"):
        transcribe_full_audio([])

    class FailedTranscriber:
        def __init__(self, *_args):
            pass

        def transcribe_chunk(self, *_args):
            raise RuntimeError("decoder failed")

    monkeypatch.setattr(transcriber_module, "WhisperTranscriber", FailedTranscriber)
    progress = []
    with pytest.raises(RuntimeError, match=r"\[0\].*decoder failed"):
        transcribe_full_audio([(Path("broken.wav"), 0)], progress_cb=progress.append)
    assert progress == [1.0]
