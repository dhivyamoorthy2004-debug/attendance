"""Settings service — CRUD for UserSettings and MCPServer."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import MCPServer, UserSettings
from app.utils.logger import logger


# ---------------------------------------------------------------------------
# UserSettings
# ---------------------------------------------------------------------------

async def get_settings(db: AsyncSession) -> UserSettings:
    result = await db.execute(select(UserSettings).limit(1))
    row = result.scalar_one_or_none()
    if row is None:
        row = UserSettings()
        db.add(row)
        await db.commit()
        await db.refresh(row)
    return row


async def update_settings(db: AsyncSession, data: dict) -> UserSettings:
    row = await get_settings(db)
    for field in ("model", "system_prompt", "temperature"):
        if field in data:
            setattr(row, field, data[field])
    await db.commit()
    await db.refresh(row)
    logger.info("UserSettings updated: %s", {k: data[k] for k in data if k != "system_prompt"})
    return row


# ---------------------------------------------------------------------------
# MCPServer
# ---------------------------------------------------------------------------

async def list_mcp_servers(db: AsyncSession) -> list[MCPServer]:
    result = await db.execute(select(MCPServer).order_by(MCPServer.created_at))
    return list(result.scalars().all())


async def create_mcp_server(db: AsyncSession, data: dict) -> MCPServer:
    srv = MCPServer(
        name=data["name"],
        url=data["url"],
        token=data.get("token"),
        is_active=data.get("is_active", True),
        selected_tools=data.get("selected_tools", []),
    )
    db.add(srv)
    await db.commit()
    await db.refresh(srv)
    logger.info("MCPServer created: %s (%s)", srv.name, srv.url)
    return srv


async def update_mcp_server(db: AsyncSession, server_id: str, data: dict) -> MCPServer | None:
    result = await db.execute(select(MCPServer).where(MCPServer.id == server_id))
    srv = result.scalar_one_or_none()
    if srv is None:
        return None
    for field in ("name", "url", "token", "is_active", "selected_tools"):
        if field in data:
            setattr(srv, field, data[field])
    await db.commit()
    await db.refresh(srv)
    return srv


async def delete_mcp_server(db: AsyncSession, server_id: str) -> bool:
    result = await db.execute(select(MCPServer).where(MCPServer.id == server_id))
    srv = result.scalar_one_or_none()
    if srv is None:
        return False
    await db.delete(srv)
    await db.commit()
    logger.info("MCPServer deleted: %s", server_id)
    return True
