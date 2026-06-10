"""History service — manage ChatSession CRUD and listing."""
from __future__ import annotations

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models import ChatMessage, ChatSession, TokenUsage
from app.utils.logger import logger


async def list_sessions(
    db: AsyncSession, search: str = "", limit: int = 100, offset: int = 0
) -> list[dict]:
    q = select(ChatSession).order_by(ChatSession.updated_at.desc())
    if search:
        q = q.where(ChatSession.title.ilike(f"%{search}%"))
    q = q.limit(limit).offset(offset)
    result = await db.execute(q)
    sessions = result.scalars().all()

    output = []
    for s in sessions:
        # Count messages
        count_result = await db.execute(
            select(func.count()).where(ChatMessage.session_id == s.id)
        )
        msg_count = count_result.scalar() or 0
        output.append(
            {
                "id": s.id,
                "title": s.title,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
                "message_count": msg_count,
            }
        )
    return output


async def get_session_messages(db: AsyncSession, session_id: str) -> list[dict]:
    result = await db.execute(
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at)
    )
    messages = result.scalars().all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "attachments": m.attachments or [],
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in messages
    ]


async def delete_session(db: AsyncSession, session_id: str) -> bool:
    result = await db.execute(select(ChatSession).where(ChatSession.id == session_id))
    session = result.scalar_one_or_none()
    if session is None:
        return False
    await db.delete(session)
    await db.commit()
    logger.info("ChatSession deleted: %s", session_id)
    return True


async def create_session(db: AsyncSession, title: str = "New Chat") -> ChatSession:
    import uuid
    session = ChatSession(id=str(uuid.uuid4()), title=title)
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def update_session_title(db: AsyncSession, session_id: str, title: str) -> bool:
    result = await db.execute(select(ChatSession).where(ChatSession.id == session_id))
    session = result.scalar_one_or_none()
    if session is None:
        return False
    session.title = title
    await db.commit()
    return True
