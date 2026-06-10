import React from 'react'
import { Button } from 'rsuite'
import { useNavigate } from 'react-router-dom'

export default function AppCard({ app }) {
  const navigate = useNavigate()
  const { name, description, icon, route } = app

  return (
    <div className="app-card">
      <div className="app-card-icon">{icon}</div>
      <h2>{name}</h2>
      <p>{description}</p>
      <Button
        appearance="primary"
        onClick={() => navigate(route)}
        style={{ marginTop: 8 }}
      >
        Open {name}
      </Button>
    </div>
  )
}
