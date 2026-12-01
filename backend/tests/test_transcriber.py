from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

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
