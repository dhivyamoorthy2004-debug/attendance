"""SQLAlchemy ORM models."""
import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import DeclarativeBase, relationship


def _uuid() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    pass


# --------------------------------------------------------------------------- #
# User / Global Settings
# --------------------------------------------------------------------------- #
class UserSettings(Base):
    __tablename__ = "user_settings"

    id = Column(String, primary_key=True, default=_uuid)
    model = Column(String, nullable=False, default="openai/google/gemma-4-e4b")
    system_prompt = Column(Text, default="")
    temperature = Column(Float, default=0.7)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), server_default=func.now())


# --------------------------------------------------------------------------- #
# MCP Servers
# --------------------------------------------------------------------------- #
class MCPServer(Base):
    __tablename__ = "mcp_servers"

    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False)
    url = Column(String, nullable=False)
    token = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    # List of tool names the user has enabled for this server
    selected_tools = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), server_default=func.now())


# --------------------------------------------------------------------------- #
# Chat Sessions
# --------------------------------------------------------------------------- #
class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String, primary_key=True, default=_uuid)
    title = Column(String, default="New Chat")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), server_default=func.now())

    messages = relationship(
        "ChatMessage", back_populates="session", cascade="all, delete-orphan", order_by="ChatMessage.created_at"
    )
    token_usages = relationship("TokenUsage", back_populates="session", cascade="all, delete-orphan")


# --------------------------------------------------------------------------- #
# Chat Messages
# --------------------------------------------------------------------------- #
class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String, primary_key=True, default=_uuid)
    session_id = Column(String, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False)
    role = Column(String, nullable=False)  # user | assistant | tool
    content = Column(Text, nullable=False)
    # Optional: store tool call metadata
    tool_calls = Column(JSON, nullable=True)
    tool_call_id = Column(String, nullable=True)
    tool_name = Column(String, nullable=True)
    # File attachments: [{name, mime_type, data}] stored as JSON
    attachments = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("ChatSession", back_populates="messages")


# --------------------------------------------------------------------------- #
# Token Usage
# --------------------------------------------------------------------------- #
class TokenUsage(Base):
    __tablename__ = "token_usages"

    id = Column(String, primary_key=True, default=_uuid)
    session_id = Column(String, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False)
    message_id = Column(String, ForeignKey("chat_messages.id", ondelete="SET NULL"), nullable=True)
    prompt_tokens = Column(Integer, default=0)
    completion_tokens = Column(Integer, default=0)
    total_tokens = Column(Integer, default=0)
    model = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    session = relationship("ChatSession", back_populates="token_usages")
