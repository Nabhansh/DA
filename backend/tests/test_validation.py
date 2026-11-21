import pytest
from services.downloader import validate_youtube_url, extract_youtube_id


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://youtu.be/dQw4w9WgXcQ", True),
        ("https://youtube.com/embed/dQw4w9WgXcQ", True),
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", True),
        ("https://www.google.com", False),
        ("not-a-url", False),
        ("", False),
    ],
)
def test_validate_youtube_url(url, expected):
    assert validate_youtube_url(url) == expected


def test_extract_youtube_id():
    assert extract_youtube_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert (
        extract_youtube_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
        == "dQw4w9WgXcQ"
    )
    assert extract_youtube_id("https://www.google.com") is None
