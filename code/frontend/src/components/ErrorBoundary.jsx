import React from 'react'

/**
 * Reusable error boundary. Catches render errors in its subtree and shows
 * a fallback UI instead of crashing the whole app.
 *
 * Props:
 *   fallback  – optional JSX to show on error (defaults to nothing / null)
 *   onError   – optional callback(error, info) for logging
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info)
    this.props.onError?.(error, info)
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) return this.props.fallback
      return null
    }
    return this.props.children
  }
}
