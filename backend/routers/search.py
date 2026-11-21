from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from database import get_db
from services.searcher import hybrid_search

router = APIRouter()


@router.get("/")
async def search(
    q: str = Query(..., min_length=2),
    video_id: str = None,
    language: str = None,
    limit: int = Query(20, le=50),
    db: Session = Depends(get_db),
):
    results = await hybrid_search(
        q, db, video_id=video_id, language=language, limit=limit
    )
    return {"query": q, "results": results}
