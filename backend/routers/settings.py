"""Read and persist user-configurable local application preferences."""

import datetime as dt
from pathlib import Path

from config import settings
from database import (
    backup_database,
    check_database_integrity,
    get_database_stats,
    get_db,
    restore_database,
    vacuum_database,
)
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from models import AppSetting
from schemas import SettingsUpdate
from sqlalchemy.orm import Session

router = APIRouter()
DEFAULT_SETTINGS = {
    "model": settings.whisper_model,
    "device": settings.default_device,
    "download_dir": settings.download_dir,
    "semantic_search_enabled": "true" if settings.semantic_search_enabled else "false",
}


def _read_settings(db: Session) -> dict[str, str]:
    result: dict[str, str] = dict(DEFAULT_SETTINGS)
    for record in db.query(AppSetting).all():
        result[str(record.key)] = str(record.value) if record.value is not None else ""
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
                raise HTTPException(
                    status_code=400, detail=f"Cannot create download directory: {exc}"
                ) from exc
            value = str(directory)
        row = db.query(AppSetting).filter_by(key=key).first()
        if row:
            row.value = value
        else:
            db.add(AppSetting(key=key, value=value))
    db.commit()
    return _read_settings(db)


@router.get("/database/stats")
def database_stats():
    """Get database statistics for monitoring."""
    return get_database_stats()


@router.get("/database/integrity")
def database_integrity():
    """Run SQLite integrity check."""
    healthy, issues = check_database_integrity()
    return {"healthy": healthy, "issues": issues}


@router.post("/database/vacuum")
def database_vacuum():
    """Run VACUUM to reclaim space and defragment the database."""
    vacuum_database()
    return {"status": "ok", "message": "Database vacuum completed"}


@router.get("/database/backup")
def download_backup():
    """Download a backup of the database."""
    import tempfile

    from starlette.background import BackgroundTask

    timestamp = dt.datetime.now(dt.UTC).strftime("%Y%m%d_%H%M%S")
    backup_filename = f"video_search_backup_{timestamp}.db"

    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        backup_path = tmp.name

    try:
        backup_database(backup_path)
        return FileResponse(
            backup_path,
            media_type="application/octet-stream",
            filename=backup_filename,
            headers={"Content-Disposition": f'attachment; filename="{backup_filename}"'},
            background=BackgroundTask(Path(backup_path).unlink, missing_ok=True),
        )
    except Exception as exc:
        Path(backup_path).unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Backup failed: {exc}") from exc


@router.post("/database/restore")
async def restore_backup(backup_file: UploadFile = File(...)):
    """Restore database from an uploaded backup file."""
    import sqlite3
    import tempfile

    max_upload_bytes = 100 * 1024 * 1024
    backup_path: str | None = None
    try:
        # Read one byte over the limit to reject oversized uploads without buffering them all.
        content = await backup_file.read(max_upload_bytes + 1)
        if not content:
            raise HTTPException(status_code=400, detail="Empty backup file")

        if len(content) > max_upload_bytes:
            raise HTTPException(status_code=413, detail="Backup file too large (max 100MB)")

        # Save to temporary file
        with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
            tmp.write(content)
            backup_path = tmp.name

        # Verify it's a valid SQLite database
        with sqlite3.connect(backup_path) as conn:
            integrity = conn.execute("PRAGMA integrity_check").fetchone()
            if integrity is None or integrity[0] != "ok":
                raise HTTPException(status_code=400, detail="Invalid SQLite database")

        # Restore
        restore_database(backup_path)
        return {
            "status": "ok",
            "message": "Database restored successfully. Please restart the application.",
        }
    except sqlite3.Error as exc:
        raise HTTPException(status_code=400, detail=f"Invalid SQLite database: {exc}") from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Restore failed: {exc}") from exc
    finally:
        await backup_file.close()
        if backup_path is not None:
            Path(backup_path).unlink(missing_ok=True)
