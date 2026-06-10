import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { CustomProvider } from 'rsuite'
import Dashboard from './pages/Dashboard.jsx'
import ChatPage from './pages/ChatPage.jsx'
import ChatHistory from './pages/ChatHistory.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

export default function App() {
  return (
    <ErrorBoundary
      fallback={
        <div style={{ padding: 40, textAlign: 'center', color: '#ef4444' }}>
          <h2>Something went wrong</h2>
          <p>Please refresh the page.</p>
        </div>
      }
    >
      <CustomProvider theme="light">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/assistant/chat" element={<ChatPage />} />
            <Route path="/assistant/chat/:sessionId" element={<ChatPage />} />
            <Route path="/assistant/history" element={<ChatHistory />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </CustomProvider>
    </ErrorBoundary>
  )
}
