"""SQLAlchemy models for videos, transcript segments, jobs and preferences."""
import datetime as dt
import enum
import uuid

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow_naive():
    """SQLite stores UTC timestamps as naive datetimes for broad compatibility."""
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)


class ProcessingStatus(str, enum.Enum):
    PENDING = "pending"
    DOWNLOADING = "downloading"
    PROCESSING = "processing"
    TRANSCRIBING = "transcribing"
    INDEXING = "indexing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class Video(Base):
    __tablename__ = "videos"

    id = Column(String(36), primary_key=True, default=new_id)
    youtube_id = Column(String(32), unique=True, nullable=False, index=True)
    title = Column(String(500), nullable=False)
    channel = Column(String(300))
    thumbnail_url = Column(Text)
    duration_seconds = Column(Integer)
    language = Column(String(20))
    status = Column(Enum(ProcessingStatus), nullable=False, default=ProcessingStatus.PENDING)
    model_used = Column(String(40), default="base")
    audio_path = Column(Text)
    created_at = Column(DateTime, default=utcnow_naive, nullable=False)
    completed_at = Column(DateTime)

    segments = relationship("TranscriptSegment", back_populates="video", cascade="all, delete-orphan")
    jobs = relationship("ProcessingJob", back_populates="video", cascade="all, delete-orphan")


class TranscriptSegment(Base):
    __tablename__ = "transcript_segments"

    id = Column(String(36), primary_key=True, default=new_id)
    video_id = Column(String(36), ForeignKey("videos.id", ondelete="CASCADE"), nullable=False, index=True)
    segment_index = Column(Integer, nullable=False)
    start_seconds = Column(Float, nullable=False)
    end_seconds = Column(Float, nullable=False)
    text = Column(Text, nullable=False)
    edited_text = Column(Text)
    confidence = Column(Float)
    video = relationship("Video", back_populates="segments")

    __table_args__ = (Index("ix_transcript_video_start", "video_id", "start_seconds"),)


class ProcessingJob(Base):
    __tablename__ = "processing_jobs"

    id = Column(String(36), primary_key=True, default=new_id)
    video_id = Column(String(36), ForeignKey("videos.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(Enum(ProcessingStatus), nullable=False, default=ProcessingStatus.PENDING)
    progress = Column(Float, default=0.0, nullable=False)
    current_step = Column(String(300))
    error_message = Column(Text)
    retry_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=utcnow_naive, nullable=False)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive, nullable=False)
    video = relationship("Video", back_populates="jobs")


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True)
    value = Column(Text)
    updated_at = Column(DateTime, default=utcnow_naive, onupdate=utcnow_naive)
