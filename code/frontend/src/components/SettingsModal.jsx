import React, { useEffect, useState, useRef } from 'react'
import {
  Modal, Button, Form, SelectPicker, Slider, Input, Divider,
  Toggle, IconButton, Message, Loader, Tag, Tooltip, Whisper, Checkbox, CheckboxGroup,
} from 'rsuite'
import {
  fetchSettings,
  updateSettings,
  fetchModels,
  fetchMCPServers,
  createMCPServer,
  updateMCPServer,
  deleteMCPServer,
  previewMCPTools,
} from '../services/api.js'

export default function SettingsModal({ open, onClose, onSaved }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // User settings
  const [model, setModel] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [temperature, setTemperature] = useState(0.7)
  const [availableModels, setAvailableModels] = useState([])

  // MCP Servers
  const [mcpServers, setMcpServers] = useState([])
  const [addingServer, setAddingServer] = useState(false)
  const [newServer, setNewServer] = useState({ name: '', url: '', token: '' })
  const [previewingTools, setPreviewingTools] = useState({}) // id → bool
  const [editingServer, setEditingServer] = useState(null)   // server object being edited

  useEffect(() => {
    if (!open) return
    setLoading(true)
    Promise.all([fetchSettings(), fetchModels(), fetchMCPServers()])
      .then(([settings, modelsData, servers]) => {
        setModel(settings.model)
        setSystemPrompt(settings.system_prompt || '')
        setTemperature(settings.temperature ?? 0.7)
        setAvailableModels((modelsData.models || []).map(m => ({ label: m, value: m })))
        setMcpServers(servers)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [open])

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateSettings({ model, system_prompt: systemPrompt, temperature })
      onSaved?.({ model, system_prompt: systemPrompt, temperature })
      onClose()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const handleAddServer = async () => {
    if (!newServer.name || !newServer.url) return
    try {
      const srv = await createMCPServer({ ...newServer, selected_tools: [] })
      setMcpServers(prev => [...prev, srv])
      setNewServer({ name: '', url: '', token: '' })
      setAddingServer(false)
    } catch (err) {
      console.error(err)
    }
  }

  const handleDeleteServer = async (id) => {
    try {
      await deleteMCPServer(id)
      setMcpServers(prev => prev.filter(s => s.id !== id))
    } catch (err) {
      console.error(err)
    }
  }

  const handleStartEdit = (server) => {
    setEditingServer({ ...server })
  }

  const handleSaveEdit = async () => {
    if (!editingServer) return
    try {
      const updated = await updateMCPServer(editingServer.id, {
        name: editingServer.name,
        url: editingServer.url,
        token: editingServer.token,
      })
      setMcpServers(prev =>
        prev.map(s => s.id === editingServer.id ? { ...s, ...updated } : s)
      )
      setEditingServer(null)
    } catch (err) {
      console.error(err)
    }
  }

  const handleFetchTools = async (server) => {
    setPreviewingTools(prev => ({ ...prev, [server.id]: true }))
    try {
      const data = await previewMCPTools(server.url, server.token)
      const toolNames = (data.tools || []).map(t => t.name)
      // Store available tools on the server object
      setMcpServers(prev =>
        prev.map(s => s.id === server.id ? { ...s, _availableTools: toolNames } : s)
      )
    } catch (err) {
      console.error(err)
    } finally {
      setPreviewingTools(prev => ({ ...prev, [server.id]: false }))
    }
  }

  const handleToolToggle = async (server, toolName, checked) => {
    const selectedTools = checked
      ? [...(server.selected_tools || []), toolName]
      : (server.selected_tools || []).filter(t => t !== toolName)
    try {
      await updateMCPServer(server.id, { selected_tools: selectedTools })
      setMcpServers(prev =>
        prev.map(s => s.id === server.id ? { ...s, selected_tools: selectedTools } : s)
      )
    } catch (err) {
      console.error(err)
    }
  }

  const handleToggleActive = async (server) => {
    const newVal = !server.is_active
    try {
      await updateMCPServer(server.id, { is_active: newVal })
      setMcpServers(prev =>
        prev.map(s => s.id === server.id ? { ...s, is_active: newVal } : s)
      )
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="md" overflow={false}>
      <Modal.Header>
        <Modal.Title>⚙ Settings</Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ maxHeight: '70vh', overflowY: 'auto', padding: '0 24px 16px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Loader size="md" content="Loading settings…" />
          </div>
        ) : (
          <>
            {/* ---- Model ---- */}
            <div className="settings-section">
              <h4>AI Model</h4>
              <SelectPicker
                data={availableModels}
                value={model}
                onChange={setModel}
                style={{ width: '100%' }}
                cleanable={false}
                searchable
                placeholder="Select model…"
              />
            </div>

            <Divider />

            {/* ---- System Prompt ---- */}
            <div className="settings-section">
              <h4>System Prompt</h4>
              <Input
                as="textarea"
                rows={5}
                value={systemPrompt}
                onChange={setSystemPrompt}
                placeholder="Enter system prompt (optional)…"
                style={{ width: '100%', resize: 'vertical' }}
              />
            </div>

            <Divider />

            {/* ---- Temperature ---- */}
            <div className="settings-section">
              <h4>Temperature — <strong>{temperature.toFixed(2)}</strong></h4>
              <Slider
                min={0}
                max={2}
                step={0.05}
                value={temperature}
                onChange={setTemperature}
                style={{ width: '100%' }}
                graduated
                progress
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b', marginTop: 4 }}>
                <span>Focused (0)</span>
                <span>Creative (2)</span>
              </div>
            </div>

            <Divider />

            {/* ---- MCP Servers ---- */}
            <div className="settings-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h4 style={{ margin: 0 }}>MCP Servers</h4>
                <Button size="xs" appearance="primary" onClick={() => setAddingServer(v => !v)}>
                  {addingServer ? 'Cancel' : '+ Add Server'}
                </Button>
              </div>

              {addingServer && (
                <div className="mcp-server-card" style={{ background: '#eff6ff', marginBottom: 16 }}>
                  <Form fluid>
                    <Form.Group>
                      <Form.ControlLabel>Name</Form.ControlLabel>
                      <Input
                        value={newServer.name}
                        onChange={v => setNewServer(p => ({ ...p, name: v }))}
                        placeholder="My MCP Server"
                      />
                    </Form.Group>
                    <Form.Group>
                      <Form.ControlLabel>URL</Form.ControlLabel>
                      <Input
                        value={newServer.url}
                        onChange={v => setNewServer(p => ({ ...p, url: v }))}
                        placeholder="http://127.0.0.1:8001/mcp"
                      />
                    </Form.Group>
                    <Form.Group>
                      <Form.ControlLabel>Token (optional)</Form.ControlLabel>
                      <Input
                        type="password"
                        value={newServer.token}
                        onChange={v => setNewServer(p => ({ ...p, token: v }))}
                        placeholder="Bearer token…"
                      />
                    </Form.Group>
                    <Button appearance="primary" onClick={handleAddServer} size="sm">
                      Save Server
                    </Button>
                  </Form>
                </div>
              )}

              {mcpServers.length === 0 && !addingServer && (
                <Message type="info">No MCP servers configured.</Message>
              )}

              {mcpServers.map(server => (
                <div key={server.id} className="mcp-server-card">
                  {editingServer?.id === server.id ? (
                    /* ---- Inline edit form ---- */
                    <Form fluid>
                      <Form.Group>
                        <Form.ControlLabel>Name</Form.ControlLabel>
                        <Input
                          value={editingServer.name}
                          onChange={v => setEditingServer(p => ({ ...p, name: v }))}
                        />
                      </Form.Group>
                      <Form.Group>
                        <Form.ControlLabel>URL</Form.ControlLabel>
                        <Input
                          value={editingServer.url}
                          onChange={v => setEditingServer(p => ({ ...p, url: v }))}
                        />
                      </Form.Group>
                      <Form.Group>
                        <Form.ControlLabel>Token (optional)</Form.ControlLabel>
                        <Input
                          type="password"
                          value={editingServer.token || ''}
                          onChange={v => setEditingServer(p => ({ ...p, token: v }))}
                        />
                      </Form.Group>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Button appearance="primary" size="sm" onClick={handleSaveEdit}>Save</Button>
                        <Button appearance="subtle" size="sm" onClick={() => setEditingServer(null)}>Cancel</Button>
                      </div>
                    </Form>
                  ) : (
                    <>
                      <div className="mcp-server-card-header">
                        <div>
                          <strong>{server.name}</strong>
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{server.url}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Toggle
                            checked={server.is_active}
                            onChange={() => handleToggleActive(server)}
                            size="sm"
                          />
                          <Button
                            size="xs"
                            appearance="subtle"
                            loading={previewingTools[server.id]}
                            onClick={() => handleFetchTools(server)}
                          >
                            Fetch Tools
                          </Button>
                          <Button
                            size="xs"
                            appearance="subtle"
                            onClick={() => handleStartEdit(server)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            appearance="subtle"
                            color="red"
                            onClick={() => handleDeleteServer(server.id)}
                          >
                            Remove
                          </Button>
                        </div>
                      </div>

                      {/* Tool selection */}
                      {server._availableTools && server._availableTools.length > 0 && (
                        <div>
                          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                            Select tools to enable:
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                            {server._availableTools.map(toolName => {
                              const isSelected = (server.selected_tools || []).includes(toolName)
                              return (
                                <span
                                  key={toolName}
                                  className={`tool-chip ${isSelected ? 'selected' : ''}`}
                                  onClick={() => handleToolToggle(server, toolName, !isSelected)}
                                >
                                  {isSelected ? '✓' : '+'} {toolName}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Show currently selected tools */}
                      {(!server._availableTools || server._availableTools.length === 0) &&
                        server.selected_tools?.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {server.selected_tools.map(t => (
                            <Tag key={t} size="sm" color="blue">{t}</Tag>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose} appearance="subtle">Cancel</Button>
        <Button onClick={handleSave} appearance="primary" loading={saving}>
          Save Settings
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
