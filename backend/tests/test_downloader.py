import pytest
from services import downloader
from services.downloader import extract_youtube_id, validate_youtube_url


def test_watch_url_with_other_query_parameters():
    url = "https://www.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ&t=30"
    assert validate_youtube_url(url)
    assert extract_youtube_id(url) == "dQw4w9WgXcQ"


def test_rejects_malformed_video_ids():
    assert not validate_youtube_url("https://youtu.be/too-short")
    assert not validate_youtube_url("https://youtu.be/dQw4w9WgXcQ/extra")


@pytest.mark.asyncio
async def test_metadata_rejects_bad_url_before_network():
    from services.downloader import extract_video_metadata

    with pytest.raises(ValueError, match="Invalid YouTube URL"):
        await extract_video_metadata("https://example.com/video")


@pytest.mark.parametrize(
    "url,expected",
    [
        ("youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("http://music.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://youtube.com/live/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://youtube.com/v/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("ftp://youtu.be/dQw4w9WgXcQ", None),
        ("https://youtu.be/a%0A", None),
        ("https://www.youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://youtu.be/a/b", None),
    ],
)
def test_youtube_url_parser_supported_and_rejected_forms(url, expected):
    assert extract_youtube_id(url) == expected


def test_disk_space_checks_failures_are_safe(monkeypatch, tmp_path):
    monkeypatch.setattr(
        downloader.shutil,
        "disk_usage",
        lambda _path: type("Usage", (), {"free": 2 * 1024**3})(),
    )
    assert downloader.check_disk_space(tmp_path, min_gb=1) == (True, 2.0)
    assert downloader.check_disk_space(tmp_path, min_gb=3) == (False, 2.0)

    def unavailable(_path):
        raise OSError("unavailable")

    monkeypatch.setattr(downloader.shutil, "disk_usage", unavailable)
    assert downloader.check_disk_space(tmp_path, min_gb=5) == (True, 0.0)


@pytest.mark.asyncio
async def test_metadata_extracts_defaults_and_optional_fields(monkeypatch):
    class FakeYoutubeDL:
        def __init__(self, options):
            assert options["skip_download"] is True

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def extract_info(self, _url, download):
            assert download is False
            return {"title": "", "uploader": "Uploader"}

    monkeypatch.setattr(downloader.yt_dlp, "YoutubeDL", FakeYoutubeDL)
    metadata = await downloader.extract_video_metadata("https://youtu.be/dQw4w9WgXcQ")

    assert metadata == {
        "id": "dQw4w9WgXcQ",
        "title": "Untitled video",
        "channel": "Uploader",
        "thumbnail": "",
        "duration": 0,
    }


@pytest.mark.asyncio
async def test_audio_download_validates_space_progress_and_extension(monkeypatch, tmp_path):
    callbacks = []
    monkeypatch.setattr(downloader, "check_disk_space", lambda *_args: (True, 10.0))

    class FakeYoutubeDL:
        def __init__(self, options):
            self.options = options

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def download(self, _urls):
            hook = self.options["progress_hooks"][0]
            hook({"status": "downloading", "total_bytes": 100, "downloaded_bytes": 50})
            hook({"status": "finished"})
            (tmp_path / "dQw4w9WgXcQ.webm").write_bytes(b"audio")

    monkeypatch.setattr(downloader.yt_dlp, "YoutubeDL", FakeYoutubeDL)
    result = await downloader.download_audio(
        "https://youtu.be/dQw4w9WgXcQ", tmp_path, callbacks.append, max_file_size_bytes=100
    )

    assert result.name == "dQw4w9WgXcQ.webm"
    assert callbacks == [0.14, 0.3]


@pytest.mark.asyncio
async def test_audio_download_rejects_insufficient_space_and_cleans_oversized_file(
    monkeypatch, tmp_path
):
    monkeypatch.setattr(downloader, "check_disk_space", lambda *_args: (False, 0.1))
    with pytest.raises(RuntimeError, match="Insufficient disk space"):
        await downloader.download_audio(
            "https://youtu.be/dQw4w9WgXcQ", tmp_path, max_file_size_bytes=1
        )

    monkeypatch.setattr(downloader, "check_disk_space", lambda *_args: (True, 10.0))

    class FakeYoutubeDL:
        def __init__(self, _options):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def download(self, _urls):
            (tmp_path / "dQw4w9WgXcQ.mp3").write_bytes(b"too large")

    monkeypatch.setattr(downloader.yt_dlp, "YoutubeDL", FakeYoutubeDL)
    with pytest.raises(RuntimeError, match="exceeds maximum size"):
        await downloader.download_audio(
            "https://youtu.be/dQw4w9WgXcQ", tmp_path, max_file_size_bytes=1
        )
    assert not (tmp_path / "dQw4w9WgXcQ.mp3").exists()


@pytest.mark.asyncio
async def test_audio_download_rejects_invalid_url_and_missing_output(monkeypatch, tmp_path):
    with pytest.raises(ValueError, match="Invalid YouTube URL"):
        await downloader.download_audio("https://example.com", tmp_path)

    monkeypatch.setattr(downloader, "check_disk_space", lambda *_args: (True, 10.0))

    class EmptyYoutubeDL:
        def __init__(self, _options):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def download(self, _urls):
            return None

    monkeypatch.setattr(downloader.yt_dlp, "YoutubeDL", EmptyYoutubeDL)
    with pytest.raises(FileNotFoundError, match="produced no file"):
        await downloader.download_audio("https://youtu.be/dQw4w9WgXcQ", tmp_path)


@pytest.mark.asyncio
async def test_download_progress_hook_rejects_predicted_oversize(monkeypatch, tmp_path):
    monkeypatch.setattr(downloader, "check_disk_space", lambda *_args: (True, 10.0))
    callback = []

    class FakeYoutubeDL:
        def __init__(self, options):
            self.hook = options["progress_hooks"][0]

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def download(self, _urls):
            self.hook({"status": "downloading", "total_bytes": 101, "downloaded_bytes": 1})

    monkeypatch.setattr(downloader.yt_dlp, "YoutubeDL", FakeYoutubeDL)
    with pytest.raises(RuntimeError, match="would exceed maximum file size"):
        await downloader.download_audio(
            "https://youtu.be/dQw4w9WgXcQ", tmp_path, callback.append, max_file_size_bytes=100
        )
    assert not callback
