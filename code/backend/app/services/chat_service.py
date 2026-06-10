"""
Chat service — handles the agentic LiteLLM loop with optional MCP tool use,
streaming tokens/events back over a WebSocket.

WebSocket message protocol (server → client):
  {"type": "stream_start",  "session_id": str, "message_id": str}
  {"type": "stream_chunk",  "content": str}
  {"type": "tool_start",    "tool_id": str, "tool_name": str, "display_text": str}
  {"type": "tool_end",      "tool_id": str, "status": "success"|"error", "result": str}
  {"type": "stream_end",    "message_id": str, "usage": {...}}
  {"type": "error",         "message": str}

WebSocket message protocol (client → server):
  {
    "type": "chat",
    "content": str,
    "settings": {
      "model": str,
      "system_prompt": str,
      "temperature": float,
      "mcp_servers": [{"id": str, "url": str, "token": str, "selected_tools": [...]}]
    }
  }
"""
from __future__ import annotations

import json
import re
import uuid
from typing import Any

import litellm
from fastapi import WebSocket
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from config import settings as app_settings
from models import ChatMessage, ChatSession, TokenUsage
from app.services.mcp_service import MCPService, build_litellm_tools
from app.utils.logger import logger

# ---------------------------------------------------------------------------
# System prompt injected for rich-content formatting
# ---------------------------------------------------------------------------
RESPONSE_FORMAT_INSTRUCTIONS = """
You are a helpful AI assistant.

## Response Formats — choose the right one:

### Option A — Plain Markdown (default)
Use for all conversational, text-only, or code replies.
Respond directly in Markdown. Do NOT wrap in JSON.

### Option B — Structured JSON (for charts, tables, diagrams, or rich UI)
When your answer contains charts, tables, diagrams, or structured HTML, output a
RAW JSON object (no code fence, no extra text) matching this schema exactly:

{
  "type": "response",
  "message": {
    "components": [
      {"type": "text",     "content": "<plain text>"},
      {"type": "markdown", "content": "<markdown string>"},
      {"type": "image",    "content": "<image url>"},
      {"type": "html",     "css": "<optional css class>", "html": "<html string>"},
      {"type": "table",    "content": {"headers": [...], "rows": [[...]]}},
      {"type": "apex-chart", "content": {"config": {<ApexCharts options with series inside config>}}},
      {"type": "mermaid",  "content": "<mermaid diagram definition string>"},
      {"type": "loader",   "content": {"status": "loading|success|error", "message": {"display_text": "<label>", "content": "<detail>"}}}
    ]
  }
}

### Option C — Mixed (Markdown explanation + Structured JSON components)
When you need BOTH narrative text AND rich components (e.g. explain something then show a chart or diagram):
1. Write your Markdown text first.
2. Add this EXACT separator on its own line: ~$~$~$
3. Immediately follow with the raw JSON object.

Example:
Here is the system architecture:
~$~$~$
{"type":"response","message":{"components":[{"type":"mermaid","content":"graph TD\\n  A-->B"}]}}

RULES:
- NEVER mix Markdown prose and JSON in the same block without the ~$~$~$ separator.
- NEVER wrap JSON in code fences (no ```json).
- Use `mermaid` for flowcharts, sequence diagrams, ER diagrams, class diagrams, state diagrams, Gantt charts, etc.
- Use `apex-chart` for bar, line, pie, area, scatter charts with numeric data.
- Use `table` for structured tabular data.
- When calling tools, briefly describe what you are doing before the tool call in Markdown.
"""


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_CODE_FENCE_RE = re.compile(
    r"^```(?:json|JSON)?\s*\n?(.+?)\n?```\s*$",
    re.DOTALL,
)


def _strip_code_fence(text: str) -> str:
    """Remove ```json ... ``` or ``` ... ``` wrappers the LLM sometimes adds."""
    stripped = text.strip()
    m = _CODE_FENCE_RE.match(stripped)
    if m:
        return m.group(1).strip()
    return stripped


def _new_id() -> str:
    return str(uuid.uuid4())


async def _get_or_create_session(db: AsyncSession, session_id: str) -> ChatSession:
    result = await db.execute(
        select(ChatSession)
        .where(ChatSession.id == session_id)
        .options(selectinload(ChatSession.messages))
    )
    session = result.scalar_one_or_none()
    if session is None:
        session = ChatSession(id=session_id, title="New Chat")
        db.add(session)
        await db.flush()
    return session


async def _build_message_history(messages: list[ChatMessage]) -> list[dict]:
    history = []
    for m in messages:
        msg: dict[str, Any] = {"role": m.role, "content": m.content}
        if m.tool_call_id:
            msg["tool_call_id"] = m.tool_call_id
        if m.tool_name:
            msg["name"] = m.tool_name
        if m.tool_calls:
            msg["tool_calls"] = m.tool_calls
        history.append(msg)
    return history


# ---------------------------------------------------------------------------
# Main chat processor
# ---------------------------------------------------------------------------

async def process_chat(
    session_id: str,
    user_message: str,
    chat_settings: dict,
    websocket: WebSocket,
    db: AsyncSession,
) -> None:
    """
    Process a user message:
      1. Persist user message
      2. Build message history
      3. Gather MCP tools (if configured)
      4. Run the agentic LiteLLM loop (stream → tool calls → stream …)
      5. Persist assistant response and token usage
    """
    model: str = chat_settings.get("model") or app_settings.DEFAULT_MODEL
    temperature: float = float(chat_settings.get("temperature", 0.7))
    system_prompt: str = chat_settings.get("system_prompt", "")
    mcp_server_configs: list[dict] = chat_settings.get("mcp_servers", [])

    try:
        # ------------------------------------------------------------------ #
        # 1. Persist user message & load history
        # ------------------------------------------------------------------ #
        # The WebSocket db session is long-lived (one session for the whole
        # connection). SQLAlchemy's identity map would otherwise cache
        # chat_session.messages from the first request and never see rows
        # committed by later turns. expire_all() forces a fresh SELECT every
        # time process_chat is called within the same connection.
        db.expire_all()

        chat_session = await _get_or_create_session(db, session_id)

        # Build full history from ALL messages loaded so far (BEFORE adding the
        # current user message). This ensures the last assistant turn is included.
        history_msgs = await _build_message_history(chat_session.messages)

        # Handle attachments (images as vision parts, text files as text)
        attachments: list[dict] = chat_settings.get("attachments", [])
        if attachments:
            content_parts: list[dict] = [{"type": "text", "text": user_message}]
            for att in attachments:
                mime = att.get("mime_type", "")
                if mime.startswith("image/"):
                    content_parts.append({
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime};base64,{att['data']}"},
                    })
                else:
                    # Plain-text file — prepend filename and append as text
                    content_parts.append({
                        "type": "text",
                        "text": f"\n\n[Attached file: {att.get('name', 'file')}]\n{att['data']}",
                    })
            llm_user_content: Any = content_parts
        else:
            llm_user_content = user_message

        # Persist current user message (with attachments)
        user_msg_db = ChatMessage(
            id=_new_id(),
            session_id=session_id,
            role="user",
            content=user_message,
            attachments=attachments if attachments else None,
        )
        db.add(user_msg_db)
        await db.flush()

        messages: list[dict] = []

        # Build system message
        full_system = (system_prompt + "\n\n" + RESPONSE_FORMAT_INSTRUCTIONS).strip()
        messages.append({"role": "system", "content": full_system})

        # All previous turns (both user and assistant messages from past requests)
        messages.extend(history_msgs)

        # Current user turn (with attachments if any)
        messages.append({"role": "user", "content": llm_user_content})

        # ------------------------------------------------------------------ #
        # 2. Gather MCP tools
        # ------------------------------------------------------------------ #
        mcp_services: list[tuple[MCPService, list[str]]] = []
        all_tool_schemas: list[dict] = []

        for srv_cfg in mcp_server_configs:
            srv = MCPService(url=srv_cfg["url"], token=srv_cfg.get("token"))
            selected = srv_cfg.get("selected_tools", [])
            if not selected:
                continue
            tool_defs = await srv.list_tools()
            schemas = build_litellm_tools(tool_defs, selected)
            all_tool_schemas.extend(schemas)
            mcp_services.append((srv, selected))

        logger.info(
            "Chat [%s]: model=%s tools=%d mcp_servers=%d",
            session_id,
            model,
            len(all_tool_schemas),
            len(mcp_services),
        )

        # ------------------------------------------------------------------ #
        # 3. Notify frontend of stream start
        # ------------------------------------------------------------------ #
        assistant_msg_id = _new_id()
        await websocket.send_json(
            {"type": "stream_start", "session_id": session_id, "message_id": assistant_msg_id}
        )

        # ------------------------------------------------------------------ #
        # 4. Agentic loop
        # ------------------------------------------------------------------ #
        litellm.api_base = app_settings.OPENAI_BASE_URL
        litellm.api_key = app_settings.OPENAI_API_KEY

        full_response = ""
        total_usage: dict = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}

        while True:
            call_kwargs: dict[str, Any] = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "stream": True,
                "api_base": app_settings.OPENAI_BASE_URL,
                "api_key": app_settings.OPENAI_API_KEY,
            }
            if all_tool_schemas:
                call_kwargs["tools"] = all_tool_schemas
                call_kwargs["tool_choice"] = "auto"

            response_stream = await litellm.acompletion(**call_kwargs)

            chunk_content = ""
            pending_tool_calls: dict[int, dict] = {}  # index → {id, name, args_str}

            async for chunk in response_stream:
                delta = chunk.choices[0].delta if chunk.choices else None
                if delta is None:
                    continue

                # Stream text content
                if delta.content:
                    chunk_content += delta.content
                    full_response += delta.content
                    await websocket.send_json({"type": "stream_chunk", "content": delta.content})

                # Accumulate tool call deltas
                if delta.tool_calls:
                    for tc_delta in delta.tool_calls:
                        idx = tc_delta.index
                        if idx not in pending_tool_calls:
                            pending_tool_calls[idx] = {"id": "", "name": "", "args": ""}
                        if tc_delta.id:
                            pending_tool_calls[idx]["id"] = tc_delta.id
                        if tc_delta.function:
                            if tc_delta.function.name:
                                pending_tool_calls[idx]["name"] += tc_delta.function.name
                            if tc_delta.function.arguments:
                                pending_tool_calls[idx]["args"] += tc_delta.function.arguments

                # Collect usage if present
                if hasattr(chunk, "usage") and chunk.usage:
                    u = chunk.usage
                    total_usage["prompt_tokens"] += getattr(u, "prompt_tokens", 0) or 0
                    total_usage["completion_tokens"] += getattr(u, "completion_tokens", 0) or 0
                    total_usage["total_tokens"] += getattr(u, "total_tokens", 0) or 0

            # No tool calls — done
            if not pending_tool_calls:
                break

            # ----------------------------------------------------------------
            # Execute tool calls
            # ----------------------------------------------------------------
            # Add assistant message with tool_calls to history
            tool_call_list = [
                {
                    "id": tc["id"],
                    "type": "function",
                    "function": {"name": tc["name"], "arguments": tc["args"]},
                }
                for tc in pending_tool_calls.values()
            ]
            messages.append(
                {
                    "role": "assistant",
                    "content": chunk_content or None,
                    "tool_calls": tool_call_list,
                }
            )

            for tc in pending_tool_calls.values():
                tool_id = tc["id"]
                tool_name = tc["name"]
                tool_display = f"Using tool: **{tool_name}**"

                # Notify frontend: tool starting
                await websocket.send_json(
                    {
                        "type": "tool_start",
                        "tool_id": tool_id,
                        "tool_name": tool_name,
                        "display_text": tool_display,
                    }
                )

                # Find which MCP service owns this tool
                try:
                    args = json.loads(tc["args"]) if tc["args"] else {}
                    tool_result = None
                    for srv, selected in mcp_services:
                        if tool_name in selected:
                            tool_result = await srv.call_tool(tool_name, args)
                            break
                    if tool_result is None:
                        tool_result = f"Tool '{tool_name}' not found on any configured MCP server."

                    await websocket.send_json(
                        {
                            "type": "tool_end",
                            "tool_id": tool_id,
                            "status": "success",
                            "result": tool_result,
                        }
                    )
                    messages.append(
                        {
                            "role": "tool",
                            "content": tool_result,
                            "tool_call_id": tool_id,
                            "name": tool_name,
                        }
                    )
                except Exception as exc:
                    error_msg = f"Tool error: {exc}"
                    logger.error("Tool '%s' failed: %s", tool_name, exc)
                    await websocket.send_json(
                        {
                            "type": "tool_end",
                            "tool_id": tool_id,
                            "status": "error",
                            "result": error_msg,
                        }
                    )
                    messages.append(
                        {
                            "role": "tool",
                            "content": error_msg,
                            "tool_call_id": tool_id,
                            "name": tool_name,
                        }
                    )

        # ------------------------------------------------------------------ #
        # 5. Persist assistant response
        # ------------------------------------------------------------------ #
        # Strip any ```json ... ``` fence the LLM may have wrapped around its output.
        full_response = _strip_code_fence(full_response)

        assistant_msg_db = ChatMessage(
            id=assistant_msg_id,
            session_id=session_id,
            role="assistant",
            content=full_response,
        )
        db.add(assistant_msg_db)

        # Update session title if first message
        if chat_session.title == "New Chat" and user_message:
            chat_session.title = user_message[:60]

        # Persist token usage
        usage_db = TokenUsage(
            session_id=session_id,
            message_id=assistant_msg_id,
            model=model,
            prompt_tokens=total_usage["prompt_tokens"],
            completion_tokens=total_usage["completion_tokens"],
            total_tokens=total_usage["total_tokens"],
        )
        db.add(usage_db)
        await db.commit()

        # Notify frontend: stream complete
        # Include the full content so the frontend can reliably render the final response
        # regardless of any partial-parse issues during streaming.
        await websocket.send_json(
            {
                "type": "stream_end",
                "message_id": assistant_msg_id,
                "content": full_response,
                "usage": total_usage,
            }
        )
        logger.info("Chat [%s] complete. Tokens used: %s", session_id, total_usage)

    except Exception as exc:
        logger.error("Chat processing error [%s]: %s", session_id, exc, exc_info=True)
        try:
            await websocket.send_json({"type": "error", "message": str(exc)})
        except Exception:
            pass
        await db.rollback()
