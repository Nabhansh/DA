import pytest

from services.downloader import extract_youtube_id, validate_youtube_url


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://youtu.be/dQw4w9WgXcQ", True),
        ("https://youtube.com/embed/dQw4w9WgXcQ", True),
        ("https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ", True),
        ("https://www.youtube.com/shorts/dQw4w9WgXcQ", True),
        ("https://www.youtube.com/live/dQw4w9WgXcQ", True),
        ("https://www.google.com/watch?v=dQw4w9WgXcQ", False),
        ("https://youtube.com.example.com/watch?v=dQw4w9WgXcQ", False),
        ("not-a-url", False),
        ("", False),
    ],
)
def test_validate_youtube_url(url, expected):
    assert validate_youtube_url(url) is expected


def test_extract_youtube_id():
    assert extract_youtube_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.youtube.com/shorts/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_id("https://www.google.com") is None
