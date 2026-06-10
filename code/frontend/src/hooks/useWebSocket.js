import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Custom hook for the chat WebSocket connection.
 *
 * Protocol (server → client):
 *   { type: 'stream_start',  session_id, message_id }
 *   { type: 'stream_chunk',  content }
 *   { type: 'tool_start',    tool_id, tool_name, display_text }
 *   { type: 'tool_end',      tool_id, status, result }
 *   { type: 'stream_end',    message_id, usage }
 *   { type: 'error',         message }
 *
 * Protocol (client → server):
 *   { type: 'chat', content, settings }
 */
export function useWebSocket(sessionId) {
  const wsRef = useRef(null)
  const [isConnected, setIsConnected] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [messages, setMessages] = useState([])     // { id, role, content, toolEvents }
  const [streamBuffer, setStreamBuffer] = useState('')
  const [toolEvents, setToolEvents] = useState({}) // tool_id → { tool_name, display_text, status, result }
  // Queued message to send once connected (handles send-while-disconnected)
  const pendingMessageRef = useRef(null)

  const addMessage = useCallback((msg) => {
    setMessages(prev => [...prev, msg])
  }, [])

  const updateLastAssistantMessage = useCallback((updater) => {
    setMessages(prev => {
      const copy = [...prev]
      const lastIdx = copy.length - 1
      if (lastIdx >= 0 && copy[lastIdx].role === 'assistant') {
        copy[lastIdx] = updater(copy[lastIdx])
      }
      return copy
    })
  }, [])

  const connect = useCallback(() => {
    if (!sessionId) return
    if (wsRef.current) {
      wsRef.current.close()
    }

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const host = window.location.host
    const url = `${protocol}://${host}/api/chat/ws/${sessionId}`
    const ws = new WebSocket(url)
    wsRef.current = ws

    ws.onopen = () => {
      setIsConnected(true)
      // Flush any message that was queued while disconnected
      if (pendingMessageRef.current) {
        const { content, chatSettings, attachments = [] } = pendingMessageRef.current
        pendingMessageRef.current = null
        ws.send(JSON.stringify({ type: 'chat', content, settings: { ...chatSettings, attachments } }))
      }
    }

    ws.onclose = () => {
      setIsConnected(false)
    }

    ws.onerror = (err) => {
      console.error('WebSocket error:', err)
    }

    ws.onmessage = (event) => {
      let data
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }

      switch (data.type) {
        case 'stream_start': {
          setIsStreaming(true)
          setStreamBuffer('')
          setToolEvents({})
          // Add placeholder assistant message
          addMessage({
            id: data.message_id,
            role: 'assistant',
            content: '',
            isStreaming: true,
            toolEvents: {},
          })
          break
        }

        case 'stream_chunk': {
          setStreamBuffer(prev => prev + data.content)
          updateLastAssistantMessage(msg => ({
            ...msg,
            content: msg.content + data.content,
          }))
          break
        }

        case 'tool_start': {
          const { tool_id, tool_name, display_text } = data
          setToolEvents(prev => ({
            ...prev,
            [tool_id]: { tool_name, display_text, status: 'loading', result: null },
          }))
          updateLastAssistantMessage(msg => ({
            ...msg,
            toolEvents: {
              ...(msg.toolEvents || {}),
              [tool_id]: { tool_name, display_text, status: 'loading', result: null },
            },
          }))
          break
        }

        case 'tool_end': {
          const { tool_id, status, result } = data
          setToolEvents(prev => ({
            ...prev,
            [tool_id]: { ...(prev[tool_id] || {}), status, result },
          }))
          updateLastAssistantMessage(msg => ({
            ...msg,
            toolEvents: {
              ...(msg.toolEvents || {}),
              [tool_id]: { ...(msg.toolEvents?.[tool_id] || {}), status, result },
            },
          }))
          break
        }

        case 'stream_end': {
          setIsStreaming(false)
          updateLastAssistantMessage(msg => ({
            ...msg,
            isStreaming: false,
            // Use the server-confirmed full content for reliable final rendering.
            // This avoids partial-JSON display issues during streaming.
            content: data.content !== undefined ? data.content : msg.content,
            usage: data.usage,
          }))
          setStreamBuffer('')
          break
        }

        case 'error': {
          setIsStreaming(false)
          updateLastAssistantMessage(msg => ({
            ...msg,
            isStreaming: false,
            error: data.message,
          }))
          break
        }

        default:
          break
      }
    }
  }, [sessionId, addMessage, updateLastAssistantMessage])

  // Reconnect when sessionId changes
  useEffect(() => {
    if (sessionId) {
      connect()
    }
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
    }
  }, [sessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  const sendMessage = useCallback((content, chatSettings, attachments = []) => {
    // Add user message optimistically
    addMessage({
      id: Date.now().toString(),
      role: 'user',
      content,
      attachments,
    })

    const payload = JSON.stringify({
      type: 'chat',
      content,
      settings: { ...chatSettings, attachments },
    })

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      // Socket not ready — queue the message; connect() will flush it on open
      pendingMessageRef.current = { content, chatSettings, attachments }
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connect()
      }
      return
    }
    wsRef.current.send(payload)
  }, [addMessage, connect])

  const loadMessages = useCallback((historicalMessages) => {
    setMessages(historicalMessages.map(m => ({
      id: m.id,
      role: m.role,
      content: m.content,
      attachments: m.attachments || [],
    })))
  }, [])

  const resetMessages = useCallback(() => {
    setMessages([])
    setStreamBuffer('')
    setToolEvents({})
  }, [])

  return {
    isConnected,
    isStreaming,
    messages,
    streamBuffer,
    sendMessage,
    loadMessages,
    resetMessages,
    connect,
  }
}
