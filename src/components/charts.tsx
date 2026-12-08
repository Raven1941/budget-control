import type { TrendPoint } from '../lib/budget'

export interface Slice { label: string; value: number; color: string; extra?: string }

/** Ring chart. Slices under 2% merge visually but stay listed in the legend. */
export function Donut({ slices, total, center, size = 132 }: { slices: Slice[]; total: string; center: string; size?: number }) {
  const sum = slices.reduce((s, x) => s + x.value, 0)
  const r = 52, c = 2 * Math.PI * r, gap = slices.length > 1 ? 2.5 : 0
  const offs = slices.map((_, i) => slices.slice(0, i).reduce((a, x) => a + (sum ? (x.value / sum) * c : 0), 0))
  return (
    <svg className="donut" width={size} height={size} viewBox="0 0 132 132" role="img" aria-label={`${center} ${total}`}>
      <circle cx="66" cy="66" r={r} fill="none" stroke="var(--soft)" strokeWidth="16" />
      {sum > 0 && slices.map((s, i) => (
        <circle key={s.label} cx="66" cy="66" r={r} fill="none" stroke={s.color} strokeWidth="16" strokeLinecap="butt"
          strokeDasharray={`${Math.max(0, (s.value / sum) * c - gap)} ${c}`} strokeDashoffset={-offs[i]} transform="rotate(-90 66 66)" />
      ))}
      <text x="66" y="62" textAnchor="middle" className="donut-center">{center}</text>
      <text x="66" y="82" textAnchor="middle" className="donut-total">{total}</text>
    </svg>
  )
}

export function Trend({ points, label, current }: { points: TrendPoint[]; label: (month: string) => string; current: string }) {
  const max = Math.max(1, ...points.flatMap((p) => [p.income, p.spent]))
  return (
    <div className="trend" role="img" aria-label="6-month trend">
      {points.map((p) => (
        <div key={p.month} className={`trend-col ${p.month === current ? 'cur' : ''}`}>
          <div className="trend-bars">
            <div className="trend-bar inc" style={{ height: `${(p.income / max) * 100}%` }} title={String(p.income)} />
            <div className="trend-bar exp" style={{ height: `${(p.spent / max) * 100}%` }} title={String(p.spent)} />
          </div>
          <div className="trend-lbl">{label(p.month)}</div>
        </div>
      ))}
    </div>
  )
}
