"""Settings routes — user preferences and MCP server configuration."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.services import mcp_service as mcp_svc
from app.services import settings_service
from app.utils.database import get_db

router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class SettingsUpdate(BaseModel):
    model: str | None = None
    system_prompt: str | None = None
    temperature: float | None = None


class MCPServerCreate(BaseModel):
    name: str
    url: str
    token: str | None = None
    is_active: bool = True
    selected_tools: list[str] = []


class MCPServerUpdate(BaseModel):
    name: str | None = None
    url: str | None = None
    token: str | None = None
    is_active: bool | None = None
    selected_tools: list[str] | None = None


# ---------------------------------------------------------------------------
# User settings
# ---------------------------------------------------------------------------

@router.get("")
async def get_settings(db: AsyncSession = Depends(get_db)):
    row = await settings_service.get_settings(db)
    return {
        "model": row.model,
        "system_prompt": row.system_prompt,
        "temperature": row.temperature,
    }


@router.put("")
async def update_settings(body: SettingsUpdate, db: AsyncSession = Depends(get_db)):
    data = body.model_dump(exclude_none=True)
    row = await settings_service.update_settings(db, data)
    return {"model": row.model, "system_prompt": row.system_prompt, "temperature": row.temperature}


# ---------------------------------------------------------------------------
# MCP Servers
# ---------------------------------------------------------------------------

@router.get("/mcp-servers")
async def list_mcp_servers(db: AsyncSession = Depends(get_db)):
    servers = await settings_service.list_mcp_servers(db)
    return [
        {
            "id": s.id,
            "name": s.name,
            "url": s.url,
            "token": s.token,
            "is_active": s.is_active,
            "selected_tools": s.selected_tools,
        }
        for s in servers
    ]


@router.post("/mcp-servers")
async def create_mcp_server(body: MCPServerCreate, db: AsyncSession = Depends(get_db)):
    srv = await settings_service.create_mcp_server(db, body.model_dump())
    return {"id": srv.id, "name": srv.name, "url": srv.url, "is_active": srv.is_active, "selected_tools": srv.selected_tools}


@router.put("/mcp-servers/{server_id}")
async def update_mcp_server(server_id: str, body: MCPServerUpdate, db: AsyncSession = Depends(get_db)):
    srv = await settings_service.update_mcp_server(db, server_id, body.model_dump(exclude_none=True))
    if srv is None:
        raise HTTPException(status_code=404, detail="MCP server not found")
    return {"id": srv.id, "name": srv.name, "url": srv.url, "is_active": srv.is_active, "selected_tools": srv.selected_tools}


@router.delete("/mcp-servers/{server_id}")
async def delete_mcp_server(server_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await settings_service.delete_mcp_server(db, server_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="MCP server not found")
    return {"detail": "Deleted"}


# ---------------------------------------------------------------------------
# Fetch tools from a remote MCP server
# ---------------------------------------------------------------------------

@router.get("/mcp-servers/{server_id}/tools")
async def fetch_mcp_tools(server_id: str, db: AsyncSession = Depends(get_db)):
    """Fetch available tool definitions from the remote MCP server."""
    from app.services import settings_service as ss
    servers = await ss.list_mcp_servers(db)
    srv = next((s for s in servers if s.id == server_id), None)
    if srv is None:
        raise HTTPException(status_code=404, detail="MCP server not found")
    client = mcp_svc.MCPService(url=srv.url, token=srv.token)
    tools = await client.list_tools()
    return {"tools": tools}


@router.post("/mcp-servers/preview-tools")
async def preview_mcp_tools(body: dict):
    """Fetch tools from a URL without saving the server."""
    url = body.get("url")
    token = body.get("token")
    if not url:
        raise HTTPException(status_code=400, detail="url is required")
    client = mcp_svc.MCPService(url=url, token=token)
    tools = await client.list_tools()
    return {"tools": tools}
