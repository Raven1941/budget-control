import { Component, useEffect, useState, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { isNetworkError } from '../lib/offline'

/** If a screen crashes, show a message with a way out instead of an empty page. */
class Boundary extends Component<{ children: ReactNode; fallback: (e: Error) => ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() { return this.state.error ? this.props.fallback(this.state.error) : this.props.children }
}

export function CrashGuard({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  return (
    <Boundary fallback={(e) => (
      <div className="page center" role="alert">
        <h1 className="h-sm">{t('crashTitle')}</h1>
        <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>{t('crashHint')}</p>
        <p className="muted tiny" style={{ margin: 0, overflowWrap: 'anywhere' }}>{e.message}</p>
        <button type="button" className="btn primary" onClick={() => { location.hash = '#/'; location.reload() }}>{t('restart')}</button>
      </div>
    )}>{children}</Boundary>
  )
}

/** An action that failed without its own message (e.g. a change the server refused) is shown here, not lost. */
export function ErrorToast() {
  const { t } = useI18n()
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    const f = (e: PromiseRejectionEvent) => {
      // no connection is already shown by the strip on top
      if (!isNetworkError(e.reason)) setMsg(String((e.reason as Error)?.message ?? e.reason))
    }
    window.addEventListener('unhandledrejection', f)
    return () => window.removeEventListener('unhandledrejection', f)
  }, [])
  if (!msg) return null
  return (
    <div className="toast err-toast" role="alert">
      <span>{t('error', { e: msg })}</span>
      <button type="button" className="link strong" onClick={() => setMsg(null)}>{t('close')}</button>
    </div>
  )
}
