"""
Chat route — WebSocket endpoint for streaming AI responses.
Also exposes REST endpoints for session management.
"""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import chat_service, history_service
from app.utils.database import get_db
from app.utils.logger import logger

router = APIRouter()


# ---------------------------------------------------------------------------
# WebSocket — streaming chat
# ---------------------------------------------------------------------------

@router.websocket("/ws/{session_id}")
async def chat_websocket(session_id: str, websocket: WebSocket, db: AsyncSession = Depends(get_db)):
    await websocket.accept()
    logger.info("WebSocket connected: session=%s", session_id)

    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)

            if data.get("type") != "chat":
                await websocket.send_json({"type": "error", "message": "Unknown message type"})
                continue

            user_content: str = data.get("content", "").strip()
            if not user_content:
                await websocket.send_json({"type": "error", "message": "Empty message"})
                continue

            chat_settings: dict = data.get("settings", {})

            await chat_service.process_chat(
                session_id=session_id,
                user_message=user_content,
                chat_settings=chat_settings,
                websocket=websocket,
                db=db,
            )

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: session=%s", session_id)
    except Exception as exc:
        logger.error("WebSocket error [%s]: %s", session_id, exc, exc_info=True)
        try:
            await websocket.send_json({"type": "error", "message": str(exc)})
        except Exception:
            pass


# ---------------------------------------------------------------------------
# REST — session management
# ---------------------------------------------------------------------------

@router.post("/sessions")
async def create_session(db: AsyncSession = Depends(get_db)):
    session = await history_service.create_session(db)
    return {"id": session.id, "title": session.title}


@router.get("/sessions/{session_id}/messages")
async def get_session_messages(session_id: str, db: AsyncSession = Depends(get_db)):
    messages = await history_service.get_session_messages(db, session_id)
    return {"messages": messages}
