import React, { useState, useMemo } from 'react'
import { Input, InputGroup } from 'rsuite'
import AppCard from '../components/AppCard.jsx'

const APPS = [
  {
    id: 'ai-assistant',
    name: 'AI Assistant',
    description:
      'An AI-powered assistant that helps with scheduling, reminders, answering questions, and more — powered by LiteLLM.',
    icon: '🤖',
    route: '/assistant/chat',
  },
]

export default function Dashboard() {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.toLowerCase()
    return APPS.filter(
      a => a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q)
    )
  }, [query])

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <h1>🏠 Personal Assistant</h1>
      </header>

      <main className="dashboard-content">
        <div className="dashboard-search">
          <InputGroup inside style={{ borderRadius: 12 }}>
            <InputGroup.Addon>🔍</InputGroup.Addon>
            <Input
              placeholder="Search apps…"
              value={query}
              onChange={setQuery}
              size="lg"
              style={{ borderRadius: 12 }}
            />
          </InputGroup>
        </div>

        {filtered.length === 0 ? (
          <div className="flex-center" style={{ padding: 80, color: '#64748b', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: '2.5rem' }}>🔍</span>
            <p style={{ margin: 0 }}>No apps match "<strong>{query}</strong>"</p>
          </div>
        ) : (
          <div className="dashboard-grid">
            {filtered.map(app => (
              <AppCard key={app.id} app={app} />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
