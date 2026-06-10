"""Chat history routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import history_service
from app.utils.database import get_db

router = APIRouter()


@router.get("")
async def list_sessions(
    search: str = "",
    limit: int = 100,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
):
    sessions = await history_service.list_sessions(db, search=search, limit=limit, offset=offset)
    return {"sessions": sessions}


@router.get("/{session_id}")
async def get_session(session_id: str, db: AsyncSession = Depends(get_db)):
    messages = await history_service.get_session_messages(db, session_id)
    return {"session_id": session_id, "messages": messages}


@router.delete("/{session_id}")
async def delete_session(session_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await history_service.delete_session(db, session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"detail": "Deleted"}


class SessionRename(BaseModel):
    title: str


@router.patch("/{session_id}/title")
async def rename_session(session_id: str, body: SessionRename, db: AsyncSession = Depends(get_db)):
    updated = await history_service.update_session_title(db, session_id, body.title)
    if not updated:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"detail": "Updated", "title": body.title}
