import React, { useMemo, useRef, useState } from 'react'
import Markdown from 'markdown-to-jsx'
import JSONToComponent from './JSONToComponent.jsx'
import LoaderComponent from './LoaderComponent.jsx'
import { tryParseAssistantJSON, extractComponents, looksLikeJSON, splitAtEmbeddedJSON } from '../utils/jsonParser.js'

const SEPARATOR = '~$~$~$'
// Regex that matches any separator-like sequence (handles LLM variations like ~$~~$~)
const SEPARATOR_RE = /[~$]{5,}/

/**
 * During streaming: remove trailing characters that could be the start of the
 * separator so we never show partial separator tokens to the user.
 * Strips any trailing run of ~ and $ chars that includes at least one ~
 * ($ alone is common in code/math, but ~$ combinations signal a separator).
 */
function safeStreamContent(content) {
  const m = /[~$]{2,}$/.exec(content)
  if (m && m[0].includes('~')) {
    return content.slice(0, m.index)
  }
  return content
}

/**
 * Split content by the separator into at most two parts:
 *  [0] = markdown/text portion
 *  [1] = JSON portion (optional, null if no separator found)
 * Uses a regex so it handles minor LLM variations in the separator.
 */
function splitBySeparator(content) {
  const m = SEPARATOR_RE.exec(content)
  if (!m) return [content, null]
  return [content.slice(0, m.index), content.slice(m.index + m[0].length).trim()]
}

/**
 * Renders a single chat message (user or assistant).
 */
export default function ChatMessage({ message }) {
  const { role, content, isStreaming, toolEvents, error, attachments } = message
  const [viewingAtt, setViewingAtt] = useState(null)  // {name, mime_type, data}
  // Holds the last successfully extracted streaming components so we can show
  // the previous chart/widget when the current partial JSON isn't parseable yet.
  const lastGoodStreamingComponentsRef = useRef(null)

  // During streaming: progressively extract complete component objects so the
  // user sees partial results rather than a plain dots indicator.
  // Strip potential partial separator from the display content first.
  const streamingComponents = useMemo(() => {
    if (!isStreaming) {
      lastGoodStreamingComponentsRef.current = null
      return null
    }
    const safe = safeStreamContent(content || '')
    const [, jsonPart] = splitBySeparator(safe)
    let jsonContent = jsonPart != null ? jsonPart : (looksLikeJSON(safe) ? safe : null)
    // Fallback: inline embedded JSON with no separator
    if (jsonContent === null && jsonPart === null) {
      const embedded = splitAtEmbeddedJSON(safe)
      if (embedded) jsonContent = embedded[1]
    }
    if (!jsonContent) return lastGoodStreamingComponentsRef.current
    const components = extractComponents(jsonContent)
    if (components?.components?.length > 0) {
      lastGoodStreamingComponentsRef.current = components
      return components
    }
    return lastGoodStreamingComponentsRef.current
  }, [content, isStreaming])

  // After streaming: split by separator and parse each part
  const { mdPart, jsonPart, parsedJSON } = useMemo(() => {
    if (role !== 'assistant' || isStreaming) return {}
    const [md, jsonStr] = splitBySeparator(content || '')

    // Part 2: parse JSON (either the jsonStr part, or the entire content if no separator)
    let jsonContent = jsonStr !== null ? jsonStr : (looksLikeJSON(md) ? md : null)
    let mdContent = jsonStr !== null ? md : (!looksLikeJSON(md) ? md : null)

    // Fallback: LLM may embed the JSON block inline in prose without the separator.
    // Detect {"type":"response"...} anywhere in the text.
    if (jsonContent === null && jsonStr === null) {
      const embedded = splitAtEmbeddedJSON(content || '')
      if (embedded) {
        mdContent = embedded[0]
        jsonContent = embedded[1]
      }
    }

    let parsed = null
    if (jsonContent) {
      parsed = tryParseAssistantJSON(jsonContent)
      if (!parsed && looksLikeJSON(jsonContent)) {
        const partial = extractComponents(jsonContent)
        if (partial?.components?.length) {
          parsed = { type: 'response', message: { components: partial.components } }
        }
      }
    }
    return { mdPart: mdContent, jsonPart: jsonStr, parsedJSON: parsed }
  }, [content, role, isStreaming])

  const timeStr = useMemo(() => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }, [])

  return (
    <div className={`message-row ${role}`}>
      <div className="message-avatar">
        {role === 'user' ? 'U' : '🤖'}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Tool events (loader components) */}
        {toolEvents && Object.keys(toolEvents).length > 0 && (
          <div style={{ marginBottom: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {Object.entries(toolEvents).map(([toolId, evt]) => (
              <LoaderComponent
                key={toolId}
                toolId={toolId}
                toolName={evt.tool_name}
                displayText={evt.display_text}
                status={evt.status}
                result={evt.result}
              />
            ))}
          </div>
        )}

        {/* File attachments preview */}
        {attachments?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {attachments.map((att, i) => (
              att.mime_type?.startsWith('image/') ? (
                <img
                  key={i}
                  src={`data:${att.mime_type};base64,${att.data}`}
                  alt={att.name}
                  title={`Click to view: ${att.name}`}
                  onClick={() => setViewingAtt(att)}
                  style={{
                    maxHeight: 80, maxWidth: 160, borderRadius: 6,
                    border: '1px solid #e2e8f0', cursor: 'pointer',
                    transition: 'opacity 0.15s',
                  }}
                  onMouseOver={e => e.currentTarget.style.opacity = '0.8'}
                  onMouseOut={e => e.currentTarget.style.opacity = '1'}
                />
              ) : (
                <span
                  key={i}
                  onClick={() => setViewingAtt(att)}
                  title={`Click to view: ${att.name}`}
                  style={{
                    fontSize: 12, background: '#f1f5f9', padding: '4px 10px',
                    borderRadius: 12, color: '#475569', border: '1px solid #e2e8f0',
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}
                >
                  📎 {att.name}
                </span>
              )
            ))}
          </div>
        )}

        {/* Attachment viewer modal */}
        {viewingAtt && (
          <div
            onClick={() => setViewingAtt(null)}
            style={{
              position: 'fixed', inset: 0, zIndex: 2000,
              background: 'rgba(0,0,0,0.75)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                background: '#fff', borderRadius: 12, padding: 24,
                maxWidth: '90vw', maxHeight: '90vh', overflow: 'auto',
                boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
                display: 'flex', flexDirection: 'column', gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14, color: '#1e293b' }}>📎 {viewingAtt.name}</strong>
                <button
                  onClick={() => setViewingAtt(null)}
                  style={{
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    fontSize: 20, color: '#64748b', lineHeight: 1, padding: '0 4px',
                  }}
                >×</button>
              </div>
              {viewingAtt.mime_type?.startsWith('image/') ? (
                <img
                  src={`data:${viewingAtt.mime_type};base64,${viewingAtt.data}`}
                  alt={viewingAtt.name}
                  style={{ maxWidth: '80vw', maxHeight: '75vh', borderRadius: 8, display: 'block' }}
                />
              ) : (
                <pre style={{
                  background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
                  padding: 16, fontSize: 13, color: '#334155',
                  maxWidth: '80vw', maxHeight: '70vh', overflow: 'auto',
                  whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0,
                }}>
                  {viewingAtt.data}
                </pre>
              )}
            </div>
          </div>
        )}

        <div className="message-bubble">
          {error ? (
            <span style={{ color: '#ef4444' }}>⚠ {error}</span>
          ) : isStreaming && !content ? (
            <div className="typing-indicator">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          ) : isStreaming ? (
            // Streaming: show safe content (strip potential partial separator)
            <StreamingContent content={content} streamingComponents={streamingComponents} />
          ) : (
            // Final: render with separator split
            <FinalContent content={content} mdPart={mdPart} jsonPart={jsonPart} parsedJSON={parsedJSON} />
          )}
          {isStreaming && content && (
            <span style={{
              display: 'inline-block', width: 2, height: '1em',
              background: 'currentColor', marginLeft: 2,
              verticalAlign: 'text-bottom',
              animation: 'blink 0.8s step-end infinite',
            }} />
          )}
        </div>

        <div className="message-time">{timeStr}</div>
      </div>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
      `}</style>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Streaming renderer
// ---------------------------------------------------------------------------
function StreamingContent({ content, streamingComponents }) {
  const safeContent = safeStreamContent(content || '')
  const [mdBefore, jsonAfterRaw] = splitBySeparator(safeContent)
  let jsonContent = jsonAfterRaw !== null ? jsonAfterRaw : (looksLikeJSON(safeContent) ? safeContent : null)
  let mdContent = jsonAfterRaw !== null ? mdBefore : (!looksLikeJSON(safeContent) ? safeContent : null)

  // Fallback: inline embedded JSON with no separator
  if (jsonContent === null && jsonAfterRaw === null) {
    const embedded = splitAtEmbeddedJSON(safeContent)
    if (embedded) {
      mdContent = embedded[0]
      jsonContent = embedded[1]
    }
  }

  return (
    <>
      {mdContent && (
        <MarkdownBlock content={mdContent} />
      )}
      {jsonContent && streamingComponents?.components?.length > 0 && (
        <JSONToComponent
          isStreaming
          data={{ type: 'response', message: { components: streamingComponents.components } }}
        />
      )}
      {!mdContent && !jsonContent && (
        <MarkdownBlock content={safeContent} />
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Final renderer (after stream_end)
// ---------------------------------------------------------------------------
function FinalContent({ content, mdPart, jsonPart, parsedJSON }) {
  if (!content) return null

  // Has separator: render md first, then JSON
  if (jsonPart != null) {
    return (
      <>
        {mdPart && <MarkdownBlock content={mdPart} />}
        {parsedJSON
          ? <JSONToComponent data={parsedJSON} />
          : looksLikeJSON(jsonPart)
            ? <div style={{ color: '#ef4444', fontSize: '0.875rem' }}>⚠ Could not render structured response.</div>
            : <MarkdownBlock content={jsonPart} />
        }
      </>
    )
  }

  // No separator: check if entire content is JSON or had embedded JSON
  if (parsedJSON) {
    return (
      <>
        {mdPart && <MarkdownBlock content={mdPart} />}
        <JSONToComponent data={parsedJSON} />
      </>
    )
  }

  // Markdown only
  return <MarkdownBlock content={content} />
}

// ---------------------------------------------------------------------------
// Shared Markdown renderer
// ---------------------------------------------------------------------------
function MarkdownBlock({ content }) {
  return (
    <Markdown
      options={{
        overrides: {
          pre: {
            component: ({ children }) => (
              <pre style={{ background: '#1e293b', color: '#e2e8f0', padding: 12, borderRadius: 8, overflowX: 'auto', fontSize: '0.85em' }}>
                {children}
              </pre>
            ),
          },
          code: {
            component: ({ children, className }) =>
              className ? (
                <code className={className}>{children}</code>
              ) : (
                <code style={{ background: 'rgba(0,0,0,0.08)', padding: '1px 5px', borderRadius: 3, fontSize: '0.88em', fontFamily: 'monospace' }}>
                  {children}
                </code>
              ),
          },
        },
      }}
    >
      {content || ''}
    </Markdown>
  )
}
