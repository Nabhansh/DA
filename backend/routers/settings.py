"""Read and persist user-configurable local application preferences."""
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from config import settings
from database import get_db
from models import AppSetting
from schemas import SettingsUpdate

router = APIRouter()
DEFAULT_SETTINGS = {
    "model": settings.whisper_model,
    "device": settings.default_device,
    "download_dir": settings.download_dir,
    "semantic_search_enabled": "true" if settings.semantic_search_enabled else "false",
}


def _read_settings(db: Session) -> dict:
    result = dict(DEFAULT_SETTINGS)
    for record in db.query(AppSetting).all():
        result[record.key] = record.value
    return result


@router.get("/")
def get_settings(db: Session = Depends(get_db)):
    return _read_settings(db)


@router.put("/")
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    updates = payload.model_dump(exclude_unset=True, exclude_none=True)
    for key, value in updates.items():
        value = str(value)
        if key == "download_dir":
            directory = Path(value).expanduser().resolve()
            try:
                directory.mkdir(parents=True, exist_ok=True)
            except OSError as exc:
                raise HTTPException(status_code=400, detail=f"Cannot create download directory: {exc}") from exc
            value = str(directory)
        row = db.query(AppSetting).filter_by(key=key).first()
        if row:
            row.value = value
        else:
            db.add(AppSetting(key=key, value=value))
    db.commit()
    return _read_settings(db)
