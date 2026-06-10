import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

// -------------------------------------------------------------------------
// Models
// -------------------------------------------------------------------------
export const fetchModels = () => api.get('/models').then(r => r.data)

// -------------------------------------------------------------------------
// Settings
// -------------------------------------------------------------------------
export const fetchSettings = () => api.get('/settings').then(r => r.data)
export const updateSettings = (data) => api.put('/settings', data).then(r => r.data)

// -------------------------------------------------------------------------
// MCP Servers
// -------------------------------------------------------------------------
export const fetchMCPServers = () => api.get('/settings/mcp-servers').then(r => r.data)
export const createMCPServer = (data) => api.post('/settings/mcp-servers', data).then(r => r.data)
export const updateMCPServer = (id, data) => api.put(`/settings/mcp-servers/${id}`, data).then(r => r.data)
export const deleteMCPServer = (id) => api.delete(`/settings/mcp-servers/${id}`).then(r => r.data)
export const fetchMCPServerTools = (id) => api.get(`/settings/mcp-servers/${id}/tools`).then(r => r.data)
export const previewMCPTools = (url, token) =>
  api.post('/settings/mcp-servers/preview-tools', { url, token }).then(r => r.data)

// -------------------------------------------------------------------------
// Chat sessions
// -------------------------------------------------------------------------
export const createSession = () => api.post('/chat/sessions').then(r => r.data)
export const fetchSessionMessages = (id) =>
  api.get(`/chat/sessions/${id}/messages`).then(r => r.data)

// -------------------------------------------------------------------------
// History
// -------------------------------------------------------------------------
export const fetchHistory = (search = '', limit = 100, offset = 0) =>
  api.get('/history', { params: { search, limit, offset } }).then(r => r.data)
export const deleteSession = (id) => api.delete(`/history/${id}`).then(r => r.data)
export const fetchHistorySession = (id) => api.get(`/history/${id}`).then(r => r.data)
export const updateSessionTitle = (id, title) =>
  api.patch(`/history/${id}/title`, { title }).then(r => r.data)
