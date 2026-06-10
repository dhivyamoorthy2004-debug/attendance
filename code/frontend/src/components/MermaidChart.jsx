import React, { useEffect, useRef } from 'react'
import mermaid from 'mermaid'

let _initialized = false
let _counter = 0

function ensureInit() {
  if (_initialized) return
  _initialized = true
  mermaid.initialize({
    startOnLoad: false,
    theme: 'neutral',
    securityLevel: 'loose',
    fontFamily: 'Inter, -apple-system, sans-serif',
  })
}

export default function MermaidChart({ chart }) {
  const ref = useRef(null)

  useEffect(() => {
    ensureInit()
    if (!ref.current || !chart) return

    const id = `mermaid-${++_counter}`
    mermaid.render(id, chart.trim())
      .then(({ svg }) => {
        if (ref.current) ref.current.innerHTML = svg
      })
      .catch((err) => {
        if (ref.current) {
          ref.current.innerHTML = `<pre style="color:#ef4444;font-size:0.8em;padding:8px">
Diagram error: ${err?.message ?? 'Unknown error'}

${chart}
</pre>`
        }
      })
  }, [chart])

  return <div ref={ref} className="mermaid-chart-wrapper" />
}
