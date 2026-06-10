"""
MCP client service — communicates with a FastMCP server using the
streamable-http transport via raw JSON-RPC 2.0 over httpx.

FastMCP streamable-http exposes a single POST endpoint (e.g. /mcp) that
accepts MCP JSON-RPC 2.0 requests and returns responses or SSE streams.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

import httpx

from app.utils.logger import logger


def _rpc(method: str, params: dict | None = None) -> dict:
    return {
        "jsonrpc": "2.0",
        "id": str(uuid.uuid4()),
        "method": method,
        **({"params": params} if params else {}),
    }


class MCPService:
    """Thin async client for a remote FastMCP server (streamable-http)."""

    def __init__(self, url: str, token: str | None = None) -> None:
        # url should be the full MCP endpoint, e.g. http://127.0.0.1:8001/mcp
        self.url = url
        self._headers: dict[str, str] = {"Content-Type": "application/json", "Accept": "application/json,text/event-stream"}
        if token:
            self._headers["Authorization"] = f"Bearer {token}"

    async def _parse_response(self, resp: httpx.Response) -> dict:
        """Parse either a plain JSON or SSE response."""
        resp.raise_for_status()
        ct = resp.headers.get("content-type", "")
        if "text/event-stream" in ct:
            text = resp.text
            result_data = None
            for line in text.splitlines():
                line = line.strip()
                if line.startswith("data:"):
                    raw = line[5:].strip()
                    if raw and raw != "[DONE]":
                        try:
                            result_data = json.loads(raw)
                        except json.JSONDecodeError:
                            pass
            if result_data is not None:
                return result_data
            raise ValueError(f"Could not parse SSE response from MCP server: {text[:500]}")
        return resp.json()

    async def _init_session(self, client: httpx.AsyncClient) -> dict[str, str]:
        """Perform the MCP initialize handshake and return headers with session ID."""
        init_payload = _rpc("initialize", {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "personal-assistant", "version": "1.0.0"},
        })
        resp = await client.post(self.url, json=init_payload, headers=self._headers)
        await self._parse_response(resp)

        session_id = resp.headers.get("mcp-session-id")
        session_headers = {**self._headers}
        if session_id:
            session_headers["mcp-session-id"] = session_id

        # Send initialized notification (no response expected)
        notif = {"jsonrpc": "2.0", "method": "notifications/initialized"}
        try:
            await client.post(self.url, json=notif, headers=session_headers)
        except Exception:
            pass  # notification errors are non-fatal

        return session_headers

    async def _post(self, payload: dict) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            session_headers = await self._init_session(client)
            resp = await client.post(self.url, json=payload, headers=session_headers)
            return await self._parse_response(resp)

    async def list_tools(self) -> list[dict[str, Any]]:
        """Return list of tool definitions from the MCP server."""
        try:
            response = await self._post(_rpc("tools/list"))
            tools_raw = response.get("result", {}).get("tools", [])
            result = []
            for t in tools_raw:
                result.append(
                    {
                        "name": t.get("name", ""),
                        "description": t.get("description", ""),
                        "parameters": t.get("inputSchema", {"type": "object", "properties": {}}),
                    }
                )
            return result
        except Exception as exc:
            logger.error("Failed to list MCP tools from %s: %s", self.url, exc)
            return []

    async def call_tool(self, tool_name: str, arguments: dict[str, Any]) -> str:
        """Execute a tool on the MCP server and return its text result."""
        payload = _rpc("tools/call", {"name": tool_name, "arguments": arguments})
        try:
            response = await self._post(payload)
            rpc_result = response.get("result", {})
            if "error" in response:
                raise RuntimeError(response["error"].get("message", "Unknown MCP error"))
            content_list = rpc_result.get("content", [])
            parts = []
            for item in content_list:
                if isinstance(item, dict):
                    parts.append(item.get("text", str(item)))
                else:
                    parts.append(str(item))
            return "\n".join(parts) if parts else str(rpc_result)
        except Exception as exc:
            logger.error("MCP tool call failed (%s): %s", tool_name, exc)
            raise


def build_litellm_tools(tool_defs: list[dict[str, Any]], selected_tools: list[str]) -> list[dict]:
    """Convert MCP tool definitions to LiteLLM OpenAI-style tool schemas."""
    schemas = []
    for t in tool_defs:
        if t["name"] not in selected_tools:
            continue
        schemas.append(
            {
                "type": "function",
                "function": {
                    "name": t["name"],
                    "description": t["description"],
                    "parameters": t.get("parameters", {"type": "object", "properties": {}}),
                },
            }
        )
    return schemas

