from unittest.mock import patch

import pytest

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
