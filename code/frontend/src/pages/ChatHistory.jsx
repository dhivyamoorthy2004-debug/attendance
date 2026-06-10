import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Loader, Modal, Message } from 'rsuite'
import { FiMessageSquare, FiEye, FiPlay, FiTrash2, FiSearch, FiPlus, FiHome, FiClock, FiMessageCircle } from 'react-icons/fi'
import { fetchHistory, deleteSession, fetchHistorySession, updateSessionTitle } from '../services/api.js'
import ChatMessage from '../components/ChatMessage.jsx'

const PAGE_SIZE = 15

function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  if (diff < 604800000) return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function ChatHistory() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [viewSession, setViewSession] = useState(null)
  const [viewLoading, setViewLoading] = useState(false)
  const [renamingId, setRenamingId] = useState(null)
  const [renameValue, setRenameValue] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    fetchHistory(search, 200)
      .then(data => setRows(data.sessions || []))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [search])

  useEffect(() => {
    const t = setTimeout(load, 300)
    return () => clearTimeout(t)
  }, [load])

  useEffect(() => { setPage(1) }, [search])

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return rows.slice(start, start + PAGE_SIZE)
  }, [rows, page])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const handleView = useCallback(async (sessionId) => {
    setViewLoading(true)
    setViewSession({ id: sessionId, messages: [] })
    try {
      const data = await fetchHistorySession(sessionId)
      setViewSession({ id: sessionId, messages: data.messages || [] })
    } catch (err) {
      console.error(err)
    } finally {
      setViewLoading(false)
    }
  }, [])

  const handleDelete = useCallback(async (id) => {
    if (!window.confirm('Delete this chat session?')) return
    try {
      await deleteSession(id)
      setRows(prev => prev.filter(r => r.id !== id))
    } catch (err) { console.error(err) }
  }, [])

  const commitRename = useCallback(async (id) => {
    if (!renameValue.trim()) { setRenamingId(null); return }
    try {
      await updateSessionTitle(id, renameValue.trim())
      setRows(prev => prev.map(r => r.id === id ? { ...r, title: renameValue.trim() } : r))
    } catch (err) { console.error(err) }
    setRenamingId(null)
  }, [renameValue])

  return (
    <div className="history-page">
      <header className="history-header">
        <Button appearance="subtle" onClick={() => navigate('/')} className="history-nav-btn">
          <FiHome style={{ marginRight: 6 }} /> Home
        </Button>
        <Button appearance="subtle" onClick={() => navigate('/assistant/chat')} className="history-nav-btn">
          🤖 AI Assistant
        </Button>
        <h1 style={{ flex: 1, margin: 0, fontSize: '1.3rem', fontWeight: 700 }}>Chat History</h1>
        <Button appearance="primary" onClick={() => navigate('/assistant/chat')}>
          <FiPlus style={{ marginRight: 6 }} /> New Chat
        </Button>
      </header>

      <main className="history-content">
        <div className="history-toolbar">
          <div style={{ position: 'relative', flex: 1, maxWidth: 460 }}>
            <FiSearch style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', zIndex: 1 }} />
            <input
              className="history-search-input"
              placeholder="Search conversations…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <span style={{ fontSize: 13, color: '#94a3b8' }}>
            {rows.length} conversation{rows.length !== 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 80 }}>
            <Loader size="lg" content="Loading history…" vertical />
          </div>
        ) : rows.length === 0 ? (
          <div className="history-empty">
            <div style={{ fontSize: 64, marginBottom: 16 }}>💬</div>
            <h3 style={{ margin: 0, color: '#334155' }}>No conversations yet</h3>
            <p style={{ color: '#64748b' }}>Start a new chat to get going!</p>
            <Button appearance="primary" onClick={() => navigate('/assistant/chat')}>Start a conversation</Button>
          </div>
        ) : (
          <>
            <div className="history-list">
              {paginated.map(session => (
                <div key={session.id} className="history-card">
                  <div className="history-card-icon"><FiMessageSquare /></div>
                  <div className="history-card-body">
                    {renamingId === session.id ? (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          autoFocus
                          className="history-rename-input"
                          value={renameValue}
                          onChange={e => setRenameValue(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') commitRename(session.id)
                            if (e.key === 'Escape') setRenamingId(null)
                          }}
                        />
                        <Button size="xs" appearance="primary" onClick={() => commitRename(session.id)}>Save</Button>
                        <Button size="xs" appearance="subtle" onClick={() => setRenamingId(null)}>Cancel</Button>
                      </div>
                    ) : (
                      <div className="history-card-title" onClick={() => navigate(`/assistant/chat/${session.id}`)}>
                        {session.title || 'Untitled Chat'}
                      </div>
                    )}
                    <div className="history-card-meta">
                      <span className="history-meta-chip">
                        <FiMessageCircle style={{ fontSize: 11 }} /> {session.message_count} messages
                      </span>
                      <span className="history-meta-chip">
                        <FiClock style={{ fontSize: 11 }} /> {formatDate(session.updated_at)}
                      </span>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>Created {formatDate(session.created_at)}</span>
                    </div>
                  </div>
                  <div className="history-card-actions">
                    <button className="history-action-btn primary" onClick={() => handleView(session.id)} title="View">
                      <FiEye /> View
                    </button>
                    <button className="history-action-btn success" onClick={() => navigate(`/assistant/chat/${session.id}`)} title="Resume">
                      <FiPlay /> Resume
                    </button>
                    <button className="history-action-btn" onClick={() => { setRenamingId(session.id); setRenameValue(session.title || '') }} title="Rename">
                      ✏️
                    </button>
                    <button className="history-action-btn danger" onClick={() => handleDelete(session.id)} title="Delete">
                      <FiTrash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="history-pagination">
                <button className="page-btn" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>← Prev</button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button key={p} className={`page-btn${p === page ? ' active' : ''}`} onClick={() => setPage(p)}>{p}</button>
                ))}
                <button className="page-btn" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next →</button>
              </div>
            )}
          </>
        )}
      </main>

      <Modal open={!!viewSession} onClose={() => setViewSession(null)} size="lg" overflow>
        <Modal.Header>
          <Modal.Title>{viewSession && rows.find(r => r.id === viewSession.id)?.title || 'Conversation'}</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: '70vh', overflowY: 'auto', padding: '16px 24px' }}>
          {viewLoading ? (
            <div style={{ textAlign: 'center', padding: 40 }}><Loader size="md" /></div>
          ) : viewSession?.messages?.length === 0 ? (
            <Message type="info">No messages in this conversation.</Message>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {(viewSession?.messages || []).map((msg, idx) => (
                <ChatMessage key={msg.id || idx} message={{ id: msg.id, role: msg.role, content: msg.content }} />
              ))}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button appearance="primary" onClick={() => { navigate(`/assistant/chat/${viewSession?.id}`); setViewSession(null) }}>
            <FiPlay style={{ marginRight: 6 }} /> Resume Chat
          </Button>
          <Button onClick={() => setViewSession(null)} appearance="subtle">Close</Button>
        </Modal.Footer>
      </Modal>
    </div>
  )
}
