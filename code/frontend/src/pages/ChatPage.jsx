import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Tag, Tooltip, Whisper } from 'rsuite'
import { FiEdit2, FiTrash2, FiCheck, FiX, FiChevronLeft, FiChevronRight, FiHelpCircle, FiUpload } from 'react-icons/fi'
import ChatMessage from '../components/ChatMessage.jsx'
import SettingsModal from '../components/SettingsModal.jsx'
import ShortcutsHelpModal from '../components/ShortcutsHelpModal.jsx'
import { useWebSocket } from '../hooks/useWebSocket.js'
import {
  createSession,
  fetchHistory,
  fetchSessionMessages,
  fetchSettings,
  fetchMCPServers,
  deleteSession,
  updateSessionTitle,
} from '../services/api.js'

// ---------------------------------------------------------------------------
// Persistent input history (shell-like, up/down navigation)
// ---------------------------------------------------------------------------
const HISTORY_KEY = 'chat_input_history'
const HISTORY_LIMIT = 50

function loadInputHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] }
}
function saveInputHistory(history) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-HISTORY_LIMIT))) } catch { /**/ }
}

// ---------------------------------------------------------------------------
// Supported upload formats
// ---------------------------------------------------------------------------
const ACCEPTED_MIME = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'text/plain', 'text/markdown', 'text/csv',
  'application/json', 'application/pdf',
]
const ACCEPTED_EXTS = '.jpg,.jpeg,.png,.gif,.webp,.txt,.md,.csv,.json,.pdf'

export default function ChatPage() {
  const { sessionId: paramSessionId } = useParams()
  const navigate = useNavigate()

  const [sessionId, setSessionId] = useState(paramSessionId || null)
  const [chatTitle, setChatTitle] = useState('New Chat')
  const [sessions, setSessions] = useState([])
  const [inputText, setInputText] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [attachments, setAttachments] = useState([])       // [{name, mime_type, data}]
  const [renamingId, setRenamingId] = useState(null)
  const [renameValue, setRenameValue] = useState('')
  const [chatSettings, setChatSettings] = useState({
    model: '',
    system_prompt: '',
    temperature: 0.7,
    mcp_servers: [],
  })

  const messagesEndRef = useRef(null)
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const historyIndexRef = useRef(-1)
  const draftRef = useRef('')
  // Prevents the paramSessionId effect from calling loadMessages when we just
  // created the session locally (which would wipe the optimistic user message).
  const isNewSessionRef = useRef(false)

  const { isConnected, isStreaming, messages, sendMessage, loadMessages, resetMessages } =
    useWebSocket(sessionId)

  // ---- Load initial settings & sessions ----
  useEffect(() => {
    Promise.all([fetchSettings(), fetchMCPServers(), fetchHistory()])
      .then(([settings, servers, history]) => {
        setChatSettings({
          model: settings.model,
          system_prompt: settings.system_prompt || '',
          temperature: settings.temperature ?? 0.7,
          mcp_servers: servers
            .filter(s => s.is_active && s.selected_tools?.length > 0)
            .map(s => ({ id: s.id, url: s.url, token: s.token, selected_tools: s.selected_tools })),
        })
        setSessions(history.sessions || [])
      })
      .catch(console.error)
  }, [])

  // ---- Load history when session changes via URL param ----
  useEffect(() => {
    if (!paramSessionId) return
    setSessionId(paramSessionId)
    // If the session was just created here, skip fetching — the messages are
    // already in state from the optimistic addMessage call in sendMessage.
    if (isNewSessionRef.current) {
      isNewSessionRef.current = false
      return
    }
    fetchSessionMessages(paramSessionId)
      .then(data => {
        loadMessages(data.messages || [])
        const hist = data.messages?.[0]
        if (hist) {
          // title from first user message
          const firstUser = data.messages.find(m => m.role === 'user')
          if (firstUser) setChatTitle(firstUser.content.slice(0, 50))
        }
      })
      .catch(console.error)
  }, [paramSessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Auto-scroll ----
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ---- Refresh sessions sidebar ----
  const refreshSessions = useCallback(() => {
    fetchHistory('', 50)
      .then(data => setSessions(data.sessions || []))
      .catch(console.error)
  }, [])

  // ---- New chat — only create session if current thread has messages ----
  const handleNewChat = useCallback(async () => {
    if (messages.length === 0) {
      // Current chat is already empty — nothing to do
      setTimeout(() => textareaRef.current?.focus(), 50)
      return
    }
    resetMessages()
    setChatTitle('New Chat')
    setSessionId(null)
    setAttachments([])
    navigate('/assistant/chat', { replace: true })
    refreshSessions()
    setTimeout(() => textareaRef.current?.focus(), 50)
  }, [navigate, resetMessages, refreshSessions, messages])

  // ---- Ensure session exists before first message ----
  const ensureSession = useCallback(async () => {
    if (sessionId) return sessionId
    const sess = await createSession()
    isNewSessionRef.current = true  // tell paramSessionId effect to skip loadMessages
    setSessionId(sess.id)
    navigate(`/assistant/chat/${sess.id}`, { replace: true })
    refreshSessions()
    return sess.id
  }, [sessionId, navigate, refreshSessions])

  // ---- Send ----
  const handleSend = useCallback(async () => {
    const text = inputText.trim()
    if ((!text && attachments.length === 0) || isStreaming) return

    // Save to input history
    const history = loadInputHistory()
    if (history[history.length - 1] !== text) {
      history.push(text)
      saveInputHistory(history)
    }
    historyIndexRef.current = -1
    draftRef.current = ''

    const currentAttachments = [...attachments]
    setInputText('')
    setAttachments([])
    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    await ensureSession()
    sendMessage(text, chatSettings, currentAttachments)
    textareaRef.current?.focus()
  }, [inputText, isStreaming, ensureSession, sendMessage, chatSettings, attachments])

  // ---- Keyboard: Enter to send, ArrowUp/Down for history navigation ----
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSend()
        return
      }

      const ta = e.target
      const lines = ta.value.split('\n')
      const cursorPos = ta.selectionStart

      if (e.key === 'ArrowUp') {
        // Navigate to previous history only when cursor is on the first line
        const linesBefore = ta.value.slice(0, cursorPos).split('\n')
        if (linesBefore.length > 1) return  // cursor not on first line

        const history = loadInputHistory()
        if (history.length === 0) return

        e.preventDefault()
        if (historyIndexRef.current === -1) {
          // Save current draft before navigating
          draftRef.current = ta.value
          historyIndexRef.current = history.length - 1
        } else if (historyIndexRef.current > 0) {
          historyIndexRef.current -= 1
        } else {
          return  // already at oldest
        }
        setInputText(history[historyIndexRef.current])
        // Move cursor to end on next tick
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            const len = textareaRef.current.value.length
            textareaRef.current.setSelectionRange(len, len)
          }
        })
        return
      }

      if (e.key === 'ArrowDown') {
        if (historyIndexRef.current === -1) return  // not navigating

        // Navigate to next history only when cursor is on the last line
        const linesAfter = ta.value.slice(cursorPos).split('\n')
        if (linesAfter.length > 1) return  // cursor not on last line

        e.preventDefault()
        const history = loadInputHistory()
        if (historyIndexRef.current < history.length - 1) {
          historyIndexRef.current += 1
          setInputText(history[historyIndexRef.current])
        } else {
          // Back to the draft
          historyIndexRef.current = -1
          setInputText(draftRef.current)
          draftRef.current = ''
        }
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            const len = textareaRef.current.value.length
            textareaRef.current.setSelectionRange(len, len)
          }
        })
      }
    },
    [handleSend]
  )

  // ---- Settings saved ----
  const handleSettingsSaved = useCallback((newSettings) => {
    fetchMCPServers().then(servers => {
      setChatSettings({
        model: newSettings.model,
        system_prompt: newSettings.system_prompt,
        temperature: newSettings.temperature,
        mcp_servers: servers
          .filter(s => s.is_active && s.selected_tools?.length > 0)
          .map(s => ({ id: s.id, url: s.url, token: s.token, selected_tools: s.selected_tools })),
      })
    })
  }, [])

  // ---- File upload ----
  const handleFileChange = useCallback(async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    const processed = await Promise.all(
      files.map(file => new Promise((resolve) => {
        const reader = new FileReader()
        const isImage = file.type.startsWith('image/')
        reader.onload = (ev) => {
          const raw = ev.target.result
          // For images: strip the "data:<mime>;base64," prefix for the LLM
          const data = isImage
            ? raw.split(',')[1]
            : raw  // text files: already plain text via readAsText
          resolve({ name: file.name, mime_type: file.type, data })
        }
        if (isImage) reader.readAsDataURL(file)
        else reader.readAsText(file)
      }))
    )
    setAttachments(prev => [...prev, ...processed])
    // Reset input so same file can be selected again
    e.target.value = ''
  }, [])

  const removeAttachment = useCallback((idx) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx))
  }, [])

  // ---- Sidebar session rename ----
  const startRename = useCallback((session) => {
    setRenamingId(session.id)
    setRenameValue(session.title || '')
  }, [])

  const commitRename = useCallback(async (id) => {
    if (!renameValue.trim()) { setRenamingId(null); return }
    try {
      await updateSessionTitle(id, renameValue.trim())
      setSessions(prev => prev.map(s => s.id === id ? { ...s, title: renameValue.trim() } : s))
      if (id === sessionId) setChatTitle(renameValue.trim())
    } catch (err) { console.error(err) }
    setRenamingId(null)
  }, [renameValue, sessionId])

  const handleSidebarDelete = useCallback(async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Delete this chat?')) return
    try {
      await deleteSession(id)
      setSessions(prev => prev.filter(s => s.id !== id))
      if (id === sessionId) {
        resetMessages()
        setSessionId(null)
        navigate('/assistant/chat', { replace: true })
      }
    } catch (err) { console.error(err) }
  }, [sessionId, navigate, resetMessages])

  // ---- Global keyboard shortcuts ----
  useEffect(() => {
    const handler = (e) => {
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key === 'n') { e.preventDefault(); handleNewChat() }
      if (ctrl && e.key === ',') { e.preventDefault(); setSettingsOpen(true) }
      if (ctrl && e.key === '/') { e.preventDefault(); setShortcutsOpen(true) }
      if (ctrl && e.key === 'k') { e.preventDefault(); textareaRef.current?.focus() }
      if (ctrl && e.key === 'b') { e.preventDefault(); setSidebarCollapsed(v => !v) }
      if (e.key === 'Escape') {
        setSettingsOpen(false)
        setShortcutsOpen(false)
        setRenamingId(null)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleNewChat])

  return (
    <div className="chat-layout">
      {/* ---- Sidebar ---- */}
      <aside className={`chat-sidebar${sidebarCollapsed ? ' collapsed' : ''}`}>
        <div className="chat-sidebar-inner">
          <div className="chat-sidebar-header">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>🤖 AI Assistant</h2>
              <button
                className="sidebar-collapse-btn"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar (Ctrl+B)"
              >
                <FiChevronLeft />
              </button>
            </div>
            <Button appearance="primary" block className="sidebar-btn" onClick={handleNewChat}>
              + New Chat
            </Button>
            <Button
              appearance="subtle" block className="sidebar-btn"
              onClick={() => navigate('/assistant/history')}
              style={{ color: '#94a3b8', background: 'transparent', border: '1px solid #334155' }}
            >
              📋 Chat History
            </Button>
          </div>

          <div className="chat-sidebar-sessions">
            {sessions.length === 0 && (
              <div style={{ padding: '20px 8px', color: '#475569', fontSize: 13, textAlign: 'center' }}>
                No previous chats
              </div>
            )}
            {sessions.map(s => (
              <div
                key={s.id}
                className={`session-item${s.id === sessionId ? ' active' : ''}`}
              >
                {renamingId === s.id ? (
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center', width: '100%' }}>
                    <input
                      autoFocus
                      className="session-rename-input"
                      value={renameValue}
                      onChange={e => setRenameValue(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') commitRename(s.id)
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                    />
                    <button className="session-action-btn" onClick={() => commitRename(s.id)} title="Save"><FiCheck /></button>
                    <button className="session-action-btn" onClick={() => setRenamingId(null)} title="Cancel"><FiX /></button>
                  </div>
                ) : (
                  <>
                    <span
                      className="session-title"
                      onClick={() => navigate(`/assistant/chat/${s.id}`)}
                      title={s.title}
                    >
                      {s.title || 'Untitled Chat'}
                    </span>
                    <div className="session-hover-actions">
                      <button
                        className="session-action-btn"
                        onClick={e => { e.stopPropagation(); startRename(s) }}
                        title="Rename"
                      ><FiEdit2 /></button>
                      <button
                        className="session-action-btn danger"
                        onClick={e => handleSidebarDelete(e, s.id)}
                        title="Delete"
                      ><FiTrash2 /></button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className="chat-sidebar-footer">
            <Button
              appearance="subtle" size="sm" block
              onClick={() => setSettingsOpen(true)}
              style={{ color: '#94a3b8', background: 'transparent', border: '1px solid #334155', marginBottom: 6 }}
            >
              ⚙ Settings
            </Button>
            <Button
              appearance="subtle" size="sm" block
              onClick={() => setShortcutsOpen(true)}
              style={{ color: '#94a3b8', background: 'transparent', border: '1px solid #334155' }}
            >
              <FiHelpCircle style={{ marginRight: 6 }} /> Shortcuts &amp; Help
            </Button>
          </div>
        </div>
      </aside>

      {/* Collapsed sidebar tab */}
      {sidebarCollapsed && (
        <button
          className="sidebar-expand-btn"
          onClick={() => setSidebarCollapsed(false)}
          title="Expand sidebar (Ctrl+B)"
        >
          <FiChevronRight />
        </button>
      )}

      {/* ---- Main ---- */}
      <main className="chat-main">
        {/* Header */}
        <div className="chat-header">
          <div className="chat-header-title">{chatTitle}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Tag color="blue" size="sm">{chatSettings.model || 'No model'}</Tag>
            <Button size="sm" appearance="subtle" onClick={() => setShortcutsOpen(true)} title="Shortcuts (Ctrl+/)">
              <FiHelpCircle />
            </Button>
            <Button size="sm" appearance="subtle" onClick={() => setSettingsOpen(true)}>⚙</Button>
            <Button size="sm" appearance="subtle" onClick={() => navigate('/')}>🏠</Button>
          </div>
        </div>

        {/* Messages */}
        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="chat-empty">
              <div className="chat-empty-icon">🤖</div>
              <h3 style={{ margin: 0, color: '#334155' }}>AI Assistant</h3>
              <p style={{ margin: 0, maxWidth: 400, lineHeight: 1.6 }}>
                Ask me anything! I can help with calculations, answer questions, generate content,
                and more. Configure tools in Settings to extend my capabilities.
              </p>
              <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>
                Press <kbd style={{ padding: '1px 6px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: 4, fontFamily: 'monospace' }}>Ctrl+/</kbd> for shortcuts
              </p>
            </div>
          )}
          {messages.map((msg, idx) => (
            <ChatMessage key={msg.id || idx} message={msg} />
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Attachment previews */}
        {attachments.length > 0 && (
          <div className="attachment-strip">
            {attachments.map((att, i) => (
              <div key={i} className="attachment-chip">
                {att.mime_type?.startsWith('image/') ? (
                  <img src={`data:${att.mime_type};base64,${att.data}`} alt={att.name} className="attachment-thumb" />
                ) : (
                  <span style={{ fontSize: 18 }}>📄</span>
                )}
                <span style={{ fontSize: 12, maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {att.name}
                </span>
                <button className="attachment-remove" onClick={() => removeAttachment(i)}>×</button>
              </div>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="chat-input-area">
          <div className="chat-input-wrapper">
            {/* Connection dot — green when connected OR when no session exists yet (idle/ready state) */}
            {(() => {
              const dotState = isConnected ? 'connected' : sessionId ? 'disconnected' : 'connected'
              const tipText = isConnected
                ? 'Connected — messages send instantly'
                : sessionId
                  ? 'Disconnected — message will be queued and sent on reconnect'
                  : 'Ready — connection will open when you send your first message'
              return (
                <Whisper
                  placement="top"
                  trigger="hover"
                  speaker={
                    <div style={{
                      background: '#1e293b', color: '#f1f5f9', padding: '6px 12px',
                      borderRadius: 8, fontSize: 12, maxWidth: 220
                    }}>
                      {tipText}
                    </div>
                  }
                >
                  <span className={`conn-dot ${dotState}`} />
                </Whisper>
              )
            })()}

            {/* Upload button */}
            <button
              className="upload-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Attach file (images, text, PDF)"
            >
              <FiUpload />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTS}
              multiple
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            <textarea
              ref={textareaRef}
              className="chat-input-textarea"
              placeholder="Type your message… (Enter to send, Shift+Enter for new line, Ctrl+/ for help)"
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isStreaming}
              rows={1}
              onInput={e => {
                e.target.style.height = 'auto'
                e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px'
              }}
            />
            <button
              className="send-btn"
              onClick={handleSend}
              disabled={(!inputText.trim() && attachments.length === 0) || isStreaming}
              title="Send message (Enter)"
            >
              {isStreaming
                ? <span style={{ fontSize: 12, width: 14, height: 14, border: '2px solid white', borderTopColor: 'transparent', borderRadius: '50%', display: 'block', animation: 'spin 0.8s linear infinite' }} />
                : '➤'}
            </button>
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </main>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onSaved={handleSettingsSaved} />
      <ShortcutsHelpModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  )
}
