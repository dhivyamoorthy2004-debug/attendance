import React from 'react'
import { Modal, Button } from 'rsuite'

const shortcuts = [
  { keys: ['Ctrl', 'N'], description: 'New chat' },
  { keys: ['Ctrl', ','], description: 'Open Settings' },
  { keys: ['Ctrl', '/'], description: 'Show keyboard shortcuts' },
  { keys: ['Ctrl', 'K'], description: 'Focus message input' },
  { keys: ['Ctrl', 'B'], description: 'Toggle sidebar' },
  { keys: ['Enter'], description: 'Send message' },
  { keys: ['Shift', 'Enter'], description: 'New line in message' },
  { keys: ['↑'], description: 'Previous message in history (when on first line)' },
  { keys: ['↓'], description: 'Next message in history (when on last line)' },
  { keys: ['Esc'], description: 'Close modals / cancel rename' },
]

export default function ShortcutsHelpModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} size="sm">
      <Modal.Header>
        <Modal.Title>⌨ Keyboard Shortcuts</Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ padding: '16px 24px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            {shortcuts.map((s, i) => (
              <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '10px 0', width: '45%' }}>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {s.keys.map((k, ki) => (
                      <React.Fragment key={ki}>
                        <kbd style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          background: '#f1f5f9',
                          border: '1px solid #cbd5e1',
                          borderRadius: 4,
                          fontSize: '0.8rem',
                          fontFamily: 'monospace',
                          color: '#334155',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                        }}>
                          {k}
                        </kbd>
                        {ki < s.keys.length - 1 && (
                          <span style={{ color: '#94a3b8', fontSize: '0.8rem', alignSelf: 'center' }}>+</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </td>
                <td style={{ padding: '10px 0 10px 16px', color: '#475569', fontSize: '0.9rem' }}>
                  {s.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: 20, padding: '12px 16px', background: '#f8fafc', borderRadius: 8, fontSize: '0.85rem', color: '#64748b' }}>
          <strong style={{ color: '#334155' }}>💡 Tips:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Use <strong>~$~$~$</strong> separator in responses to mix Markdown and structured JSON</li>
            <li>Upload images (JPEG, PNG, GIF, WebP) for vision queries</li>
            <li>Upload text files (.md, .txt, .csv, .json) to include in context</li>
            <li>Use Mermaid syntax for flowcharts, sequence diagrams, and more</li>
          </ul>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose} appearance="primary">Got it</Button>
      </Modal.Footer>
    </Modal>
  )
}
