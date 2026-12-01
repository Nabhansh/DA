"""Pydantic request and response schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TranscriptionRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)
    model: str | None = Field(default=None, pattern=r"^(tiny|base|small|medium|large-v3)$")
    device: str | None = Field(default=None, pattern=r"^(auto|cpu|cuda)$")


class JobResponse(BaseModel):
    job_id: str
    video_id: str
    status: str


class JobStatus(BaseModel):
    model_config = ConfigDict(from_attributes=True, use_enum_values=True)
    id: str
    video_id: str
    status: str
    progress: float = 0.0
    current_step: str | None = None
    error_message: str | None = None
    retry_count: int = 0
    created_at: datetime | None = None
    updated_at: datetime | None = None


class SegmentUpdate(BaseModel):
    text: str = Field(min_length=1, max_length=30000)


class SettingsUpdate(BaseModel):
    model: str | None = Field(default=None, pattern=r"^(tiny|base|small|medium|large-v3)$")
    device: str | None = Field(default=None, pattern=r"^(auto|cpu|cuda)$")
    download_dir: str | None = Field(default=None, min_length=1, max_length=4096)
