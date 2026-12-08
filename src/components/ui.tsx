import type { ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import type { Source } from '../lib/types'

export function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
export const ICONS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  list: 'M4 6h16M4 12h16M4 18h10',
  plus: 'M12 5v14M5 12h14',
  card: 'M3 6h18v12H3zM3 10h18',
  pie: 'M12 3v9h9M21 12a9 9 0 1 1-9-9',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  scan: 'M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M7 12h10',
  back: 'M15 18l-6-6 6-6',
}

export function Bar({ pct, tone }: { pct: number; tone: 'ok' | 'warn' | 'over' | 'soft' }) {
  return (
    <div className="bar" role="presentation">
      <div className={`bar-fill ${tone}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}

export function SourceBadge({ source }: { source: Source }) {
  const { t } = useI18n()
  return <span className={`badge src-${source}`}>{t(`s_${source}`)}</span>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}
