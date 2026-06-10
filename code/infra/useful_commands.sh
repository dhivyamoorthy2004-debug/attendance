# Terminal 1 — MCP Server
cd mcp_server && python server.py

# Terminal 2 — Backend
cd backend && uvicorn app.main:app --reload --port 8000

# Terminal 3 — Frontend
cd frontend && npm run dev