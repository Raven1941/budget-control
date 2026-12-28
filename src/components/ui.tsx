import { useState, type CSSProperties, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import type { Source } from '../lib/types'
import { catStyle, type CatLike } from '../lib/catStyle'
import { picUrl } from '../lib/catPics'
import { budgetTone } from '../lib/budget'
import { fmtMoney } from '../lib/money'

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
  chev: 'M9 6l6 6-6 6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  users: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  filter: 'M3 5h18M6 12h12M10 19h4',
  calendar: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  camera: 'M4 8a2 2 0 0 1 2-2h2l2-2h4l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  split: 'M16 3h5v5M8 3H3v5M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3M21 3l-7.17 7.17',
  x: 'M18 6 6 18M6 6l12 12',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5zM9 12l2 2 4-4',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.01',
}

/** 3D picture for an emoji. Shows the emoji itself when there is no picture, or it can't load (first run offline). */
export function EmojiPic({ emoji }: { emoji: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const url = picUrl(emoji)
  if (!url || failed === url) return <>{emoji}</>
  return <img className="emoji-pic" src={url} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(url)} />
}

export function CatIcon({ category, size = 'md' }: { category: CatLike | undefined | null; size?: 'md' | 'sm' | 'lg' | 'xs' }) {
  const { icon, color } = catStyle(category)
  if (category?.image_url) return <span className={`cat-ico img ${size}`} aria-hidden="true"><img src={category.image_url} alt="" loading="lazy" /></span>
  return (
    <span className={`cat-ico ${size}`} style={{ '--cat': color } as CSSProperties} aria-hidden="true"><EmojiPic emoji={icon} /></span>
  )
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

/** "$120 left" (green) · "Almost used: $20 left" (amber) · "Over by $45" (red), under a budget bar. */
export function BudgetHint({ spent, limit }: { spent: number; limit: number }) {
  const { t, lang } = useI18n()
  if (limit <= 0) return null
  const tone = budgetTone(spent, limit)
  const left = Math.abs(limit - spent)
  const text = tone === 'over' ? t('overBy', { x: fmtMoney(left, lang) }) : tone === 'warn' ? t('almostUsed', { x: fmtMoney(left, lang) }) : t('leftX', { x: fmtMoney(left, lang) })
  return <div className={`budget-hint ${tone}`}>{tone !== 'ok' && <span className="hint-dot" aria-hidden="true" />}{text}</div>
}
