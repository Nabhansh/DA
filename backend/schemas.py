"""Pydantic request and response schemas."""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class TranscriptionRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)
    model: Optional[str] = Field(default=None, pattern=r"^(tiny|base|small|medium|large-v3)$")
    device: Optional[str] = Field(default=None, pattern=r"^(auto|cpu|cuda)$")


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
    current_step: Optional[str] = None
    error_message: Optional[str] = None
    retry_count: int = 0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class SegmentUpdate(BaseModel):
    text: str = Field(min_length=1, max_length=30000)


class SettingsUpdate(BaseModel):
    model: Optional[str] = Field(default=None, pattern=r"^(tiny|base|small|medium|large-v3)$")
    device: Optional[str] = Field(default=None, pattern=r"^(auto|cpu|cuda)$")
    download_dir: Optional[str] = Field(default=None, min_length=1, max_length=4096)
