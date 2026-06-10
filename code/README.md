# Personal Assistant

A full-stack AI assistant application with:

- **Frontend** — Vite + React (JSX), rsuite UI, AG Grid, ApexCharts, WebSocket streaming
- **Backend** — FastAPI, LiteLLM, SQLAlchemy (async / PostgreSQL), WebSocket
- **MCP Server** — FastMCP with a calculator tool

---

## Architecture

```
frontend/         Vite React app (port 5173)
backend/          FastAPI app    (port 8000)
mcp_server/       FastMCP server (port 8001)
```

---

## Quick Start

### 1. Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL running locally with the credentials in `backend/.env`

### 2. MCP Server

```bash
cd mcp_server
pip install -r requirements.txt
python server.py
# → http://127.0.0.1:8001/mcp
```

### 3. Backend

```bash
cd backend
pip install -r requirements.txt

# The .env file is already pre-filled with:
#   OPENAI_BASE_URL=http://127.0.0.1:1234/v1
#   OPENAI_API_KEY=123
#   DB_* credentials

uvicorn app.main:app --reload --port 8000
# → http://127.0.0.1:8000
# → http://127.0.0.1:8000/docs  (Swagger UI)
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

---

## Backend Configuration

Edit `backend/app/config.py` to change:

| Setting | Default | Description |
|---|---|---|
| `DEFAULT_MODEL` | `openai/google/gemma-4-e4b` | LiteLLM model string |
| `OPENAI_BASE_URL` | `http://127.0.0.1:1234/v1` | OpenAI-compatible endpoint |
| `OPENAI_API_KEY` | `123` | API token |

Environment variables in `backend/.env` override `config.py` defaults.

---

## Features

### Chat Page (`/assistant/chat`)

- Real-time streaming AI responses via WebSocket
- Structured JSON responses with:
  - Plain text & Markdown
  - Tables (AG Grid)
  - Charts (ApexCharts)
  - Images & HTML
  - Tool-execution loaders (click for details)
- Agentic tool-use loop (LLM → MCP tool → LLM)
- Settings modal: model, system prompt, temperature, MCP server & tool selection
- Session sidebar with past conversations

### Chat History (`/assistant/history`)

- Searchable AG Grid table of all sessions
- View full conversation in modal
- Resume a past conversation
- Delete sessions

### Settings Modal

- Model selection (fetched live from the LM Studio endpoint)
- System prompt editor
- Temperature slider (0 → 2)
- MCP server management: add/remove, toggle active, fetch & select individual tools

### MCP Server

URL: `http://127.0.0.1:8001/mcp`

| Tool | Description |
|---|---|
| `calculator` | Evaluates a math expression (`sqrt`, `sin`, `cos`, `log`, `pi`, `e`, …) |

---

## WebSocket Protocol

**Client → Server**
```json
{ "type": "chat", "content": "user message", "settings": { "model": "...", "system_prompt": "...", "temperature": 0.7, "mcp_servers": [...] } }
```

**Server → Client**
```json
{ "type": "stream_start",  "session_id": "...", "message_id": "..." }
{ "type": "stream_chunk",  "content": "token" }
{ "type": "tool_start",    "tool_id": "...", "tool_name": "calculator", "display_text": "Using tool: calculator" }
{ "type": "tool_end",      "tool_id": "...", "status": "success", "result": "42" }
{ "type": "stream_end",    "message_id": "...", "usage": { "prompt_tokens": 10, "completion_tokens": 50, "total_tokens": 60 } }
{ "type": "error",         "message": "..." }
```

---

## Database Schema

| Table | Description |
|---|---|
| `user_settings` | Global model / prompt / temperature |
| `mcp_servers` | Configured MCP server URLs and active tools |
| `chat_sessions` | Conversation sessions |
| `chat_messages` | Individual messages (user / assistant / tool) |
| `token_usages` | Token usage per response |

Tables are created automatically on startup via SQLAlchemy `create_all`.
