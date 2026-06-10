import React, { useState } from 'react'
import { Modal, Button, Tag } from 'rsuite'

/**
 * Loader component for tool execution status.
 * Clicking it (when status is success or error) opens a modal with details.
 */
export default function LoaderComponent({ toolId, toolName, displayText, status, result }) {
  const [modalOpen, setModalOpen] = useState(false)

  const canClick = status === 'success' || status === 'error'

  const icon = {
    loading: <span className="loader-spinner" />,
    success: '✓',
    error: '✕',
  }[status] || <span className="loader-spinner" />

  const label = displayText || toolName || 'Processing…'

  return (
    <>
      <span
        className={`loader-component ${status}`}
        onClick={canClick ? () => setModalOpen(true) : undefined}
        title={canClick ? 'Click to view details' : undefined}
        style={{ cursor: canClick ? 'pointer' : 'default' }}
      >
        {icon}
        <span>{label}</span>
        {status === 'loading' && <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>…</span>}
      </span>

      {canClick && (
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} size="md">
          <Modal.Header>
            <Modal.Title>
              Tool: <strong>{toolName}</strong>
              {' '}
              <Tag color={status === 'success' ? 'green' : 'red'}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </Tag>
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div style={{ fontFamily: 'monospace', whiteSpace: 'pre-wrap', background: '#f8fafc', padding: 16, borderRadius: 8, fontSize: '0.875rem' }}>
              {result || 'No result data.'}
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button onClick={() => setModalOpen(false)} appearance="primary">Close</Button>
          </Modal.Footer>
        </Modal>
      )}
    </>
  )
}
