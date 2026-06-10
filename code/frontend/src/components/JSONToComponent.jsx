import React, { useEffect, useMemo, useRef } from 'react'
import ReactApexChart from 'react-apexcharts'
import Markdown from 'markdown-to-jsx'
import { AgGridReact } from 'ag-grid-react'
import 'ag-grid-community/styles/ag-grid.css'
import 'ag-grid-community/styles/ag-theme-quartz.css'
import LoaderComponent from './LoaderComponent.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import MermaidChart from './MermaidChart.jsx'

/**
 * JSONToComponent — parses a structured assistant JSON response and
 * renders each component appropriately.
 *
 * Expected shape:
 * {
 *   type: "response",
 *   message: {
 *     components: [
 *       { type: "text" | "markdown" | "image" | "html" | "loader" | "apex-chart" | "table", ... }
 *     ]
 *   }
 * }
 */
export default function JSONToComponent({ data, isStreaming = false }) {
  if (!data || !data.message?.components) return null
  return (
    <div className="json-response">
      {data.message.components.map((comp, idx) => (
        <ErrorBoundary key={idx}>
          <ComponentRenderer component={comp} isStreaming={isStreaming} />
        </ErrorBoundary>
      ))}
    </div>
  )
}

/**
 * Recursively walk a chart config object and ensure every `formatter` key
 * is a real JS function. ApexCharts crashes (c3 is not a function) if it
 * receives a string for a formatter, even a template like "{value} B".
 *
 * Conversion rules for string formatters:
 *  - Looks like function source → eval via new Function
 *  - Contains {value}          → template replacement fn
 *  - Anything else             → identity (return val as-is)
 */
function sanitizeFormatters(obj) {
  if (!obj || typeof obj !== 'object') return obj
  if (Array.isArray(obj)) return obj.map(sanitizeFormatters)
  const result = {}
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'formatter' && typeof v === 'string') {
      const src = v.trim()
      if (/^function[\s(]/.test(src) || /^(?:\w+|\([^)]*\))\s*=>/.test(src)) {
        try {
          // eslint-disable-next-line no-new-func
          result[k] = new Function(`return (${src})`)()
        } catch {
          result[k] = (val) => val
        }
      } else if (src.includes('{value}')) {
        // ApexCharts template string like "{value} Billion"
        result[k] = (val) => src.replace('{value}', val == null ? '' : val)
      } else {
        // Unknown string — pass value through to avoid crash
        result[k] = (val) => val
      }
    } else {
      result[k] = sanitizeFormatters(v)
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// Apex chart: error boundary that resets on each new streaming chunk and
// falls back to the last successfully-rendered chart config on error.
// ---------------------------------------------------------------------------
class ChartErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidUpdate(prevProps) {
    // When streaming produces new data (retryKey changes), clear error and retry
    if (this.state.hasError && prevProps.retryKey !== this.props.retryKey) {
      this.setState({ hasError: false })
    }
  }

  render() {
    if (this.state.hasError) {
      const lastGood = this.props.lastGoodRef?.current
      if (!lastGood) return null
      // Re-render with the last known-good options (it worked before, so it
      // should work again; outer ErrorBoundary catches if it somehow doesn't).
      return (
        <div className="chat-chart-wrapper">
          <ReactApexChart
            options={lastGood.options}
            series={lastGood.series}
            type={lastGood.type}
            height={lastGood.height}
            width="100%"
          />
        </div>
      )
    }
    return this.props.children
  }
}

// Renders a chart and records the config after each successful render so
// ApexChartRenderer can use it as a fallback if a later render fails.
function SuccessfulChart({ options, series, type, height, onSuccess }) {
  const dataRef = useRef({ options, series, type, height })
  dataRef.current = { options, series, type, height }
  // Runs after every successful render (no throws from ReactApexChart)
  useEffect(() => { onSuccess(dataRef.current) })
  return (
    <div className="chat-chart-wrapper">
      <ReactApexChart options={options} series={series} type={type} height={height} width="100%" />
    </div>
  )
}

// Full apex-chart renderer: renders progressively during streaming and keeps
// the last successfully-rendered chart config as a fallback for errors.
const PIE_TYPES = new Set(['pie', 'donut', 'radialBar'])

function ApexChartRenderer({ component, isStreaming }) {
  const lastGoodRef = useRef(null)

  const chartContent = component.content || {}
  const configBase = chartContent.config || {}
  const { config: _ignored, ...topLevelChartKeys } = chartContent
  const rawConfig = { ...topLevelChartKeys, ...configBase }
  const { series: rawSeries = [], ...restConfig } = rawConfig

  // Determine chart type early so we know how to handle series format.
  // Pie/donut/radialBar use a flat numeric array; all others use [{name, data}].
  const chartType = restConfig.chart?.type || 'bar'
  const isPie = PIE_TYPES.has(chartType)

  let series, hasData
  if (isPie) {
    // Flat numeric array: [40, 35]
    series = Array.isArray(rawSeries)
      ? rawSeries.map(v => { const n = Number(v); return isNaN(n) ? 0 : n })
      : []
    hasData = series.length > 0
  } else {
    series = (Array.isArray(rawSeries) ? rawSeries : []).map(s => ({
      name: s?.name ?? '',
      data: Array.isArray(s?.data)
        ? s.data.map(v => {
            if (v === null || v === undefined) return 0
            if (typeof v === 'object') return { x: v.x ?? 0, y: v.y ?? 0 }
            const n = Number(v)
            return isNaN(n) ? 0 : n
          })
        : [],
    }))
    hasData = series.length > 0 && series.some(s => s.data.length > 0)
  }

  const xaxis = !isPie && restConfig.xaxis
    ? {
        ...restConfig.xaxis,
        categories: Array.isArray(restConfig.xaxis.categories)
          ? restConfig.xaxis.categories.map(String)
          : restConfig.xaxis.categories,
      }
    : undefined

  const rawOptions = {
    ...restConfig,
    ...(xaxis ? { xaxis } : {}),
    chart: {
      toolbar: { show: false },
      ...(restConfig.chart || {}),
      animations: { enabled: false },
    },
  }

  const options = sanitizeFormatters(rawOptions)
  const chartHeight = options.chart?.height || 350

  // retryKey: changes when data size changes so ChartErrorBoundary retries on new chunks
  const retryKey = hasData
    ? (isPie ? series.length : series.reduce((acc, s) => acc + s.data.length, 0))
    : 'nodata'

  function handleSuccess(data) {
    lastGoodRef.current = data
  }

  // No parseable data yet and nothing previously rendered — show placeholder
  if (!hasData && !lastGoodRef.current) {
    return (
      <div className="chat-chart-placeholder">
        <span className="chat-chart-placeholder-icon">📊</span>
        <span>{isStreaming ? 'Chart loading…' : 'No chart data available.'}</span>
      </div>
    )
  }

  // Use current data when available; fall back to last good config otherwise
  const toRender = hasData
    ? { options, series, type: chartType, height: chartHeight }
    : lastGoodRef.current

  return (
    <ChartErrorBoundary retryKey={retryKey} lastGoodRef={lastGoodRef}>
      <SuccessfulChart
        options={toRender.options}
        series={toRender.series}
        type={toRender.type}
        height={toRender.height}
        onSuccess={handleSuccess}
      />
    </ChartErrorBoundary>
  )
}

function ComponentRenderer({ component, isStreaming = false }) {
  const { type } = component

  switch (type) {
    case 'text':
      return (
        <Markdown
          options={{
            overrides: {
              code: {
                component: ({ children, className }) => (
                  <code
                    className={className}
                    style={{
                      background: '#1e293b', color: '#e2e8f0',
                      padding: '2px 6px', borderRadius: 4,
                      fontSize: '0.85em', fontFamily: 'monospace',
                    }}
                  >{children}</code>
                ),
              },
            },
          }}
        >{component.content || ''}</Markdown>
      )

    case 'markdown':
      return (
        <Markdown
          options={{
            overrides: {
              code: {
                component: ({ children, className }) => (
                  <code
                    className={className}
                    style={{
                      background: '#1e293b',
                      color: '#e2e8f0',
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontSize: '0.85em',
                      fontFamily: 'monospace',
                    }}
                  >
                    {children}
                  </code>
                ),
              },
            },
          }}
        >
          {component.content || ''}
        </Markdown>
      )

    case 'image':
      return (
        <img
          src={component.content}
          alt="AI response"
          style={{ maxWidth: '100%', borderRadius: 8, margin: '8px 0' }}
          onError={(e) => { e.target.style.display = 'none' }}
        />
      )

    case 'html':
      return (
        <div
          className={component.css || ''}
          dangerouslySetInnerHTML={{ __html: component.html || '' }}
          style={{ margin: '8px 0' }}
        />
      )

    case 'loader': {
      const content = component.content
      if (typeof content === 'string') {
        return (
          <LoaderComponent
            toolId={`inline-${Math.random()}`}
            toolName=""
            displayText={content}
            status="loading"
            result={null}
          />
        )
      }
      const { status = 'loading', message: msgObj } = content || {}
      const displayText = msgObj?.display_text || msgObj?.content || 'Processing…'
      const result = msgObj ? `${msgObj.content || ''}` : null
      return (
        <LoaderComponent
          toolId={`inline-${Math.random()}`}
          toolName=""
          displayText={displayText}
          status={status}
          result={result}
        />
      )
    }

    case 'mermaid':
      return (
        <div className="chat-mermaid-wrapper">
          <MermaidChart chart={component.content || ''} />
        </div>
      )

    case 'apex-chart':
      return <ApexChartRenderer component={component} isStreaming={isStreaming} />

    case 'table': {
      const tableContent = component.content || {}
      const headers = tableContent.headers || []
      const rows = tableContent.rows || []
      return <TableComponent headers={headers} rows={rows} />
    }

    default:
      return (
        <pre style={{ fontSize: '0.8rem', color: '#64748b' }}>
          {JSON.stringify(component, null, 2)}
        </pre>
      )
  }
}

function TableComponent({ headers, rows }) {
  const columnDefs = useMemo(
    () =>
      headers.map((h, i) => ({
        field: `col_${i}`,
        headerName: h,
        flex: 1,
        sortable: true,
        filter: true,
        resizable: true,
      })),
    [headers]
  )

  const rowData = useMemo(
    () =>
      rows.map((row) => {
        const obj = {}
        headers.forEach((_, i) => {
          obj[`col_${i}`] = row[i] ?? ''
        })
        return obj
      }),
    [rows, headers]
  )

  return (
    <div
      className="ag-theme-quartz chat-table-wrapper"
      style={{ height: Math.min(300, 50 + rows.length * 42), width: '100%' }}
    >
      <AgGridReact
        columnDefs={columnDefs}
        rowData={rowData}
        suppressMovableColumns
        domLayout="normal"
      />
    </div>
  )
}
