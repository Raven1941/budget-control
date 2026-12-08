import type { Frequency, Recurring } from './types'
import type { CreditLine } from './budget'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const parse = (s: string) => s.split('-').map(Number) as [number, number, number]

/** The k-th occurrence (k = 0 is the start). Month-based steps keep the start day, clamped to short months (31 Jan -> 28 Feb -> 31 Mar). */
export function occurrence(start: string, freq: Frequency, k: number): string {
  const [y, m, d] = parse(start)
  if (freq === 'weekly' || freq === 'biweekly') {
    const x = new Date(y, m - 1, d + k * (freq === 'weekly' ? 7 : 14))
    return iso(x.getFullYear(), x.getMonth() + 1, x.getDate())
  }
  const months = k * (freq === 'monthly' ? 1 : freq === 'quarterly' ? 3 : 12)
  const first = new Date(y, m - 1 + months, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return iso(first.getFullYear(), first.getMonth() + 1, Math.min(d, last))
}

/** First occurrence strictly after `after`. */
export function nextAfter(start: string, freq: Frequency, after: string): string {
  let k = 0
  // rough jump forward, then step
  const span = (Date.parse(after) - Date.parse(start)) / 86400000
  if (span > 0) k = Math.max(0, Math.floor(span / ({ weekly: 7, biweekly: 14, monthly: 31, quarterly: 92, yearly: 366 }[freq])) - 1)
  while (occurrence(start, freq, k) <= after) k++
  return occurrence(start, freq, k)
}

/** First occurrence on or after `from` (used when creating a series). */
export function firstOnOrAfter(start: string, freq: Frequency, from: string): string {
  return start >= from ? start : nextAfter(start, freq, addDaysISO(from, -1))
}

export function addDaysISO(date: string, n: number): string {
  const [y, m, d] = parse(date)
  const x = new Date(y, m - 1, d + n)
  return iso(x.getFullYear(), x.getMonth() + 1, x.getDate())
}

export interface UpcomingItem {
  key: string
  date: string
  name: string
  amount: number
  currency: string
  direction: Recurring['direction']
  kind: 'recurring' | 'credit'
  overdue: boolean
  recurring?: Recurring
  categoryId?: string | null
}

/** Bills and income coming up within `days` days of today, plus anything overdue. Each series shows every occurrence in the window. */
export function upcoming(recurring: Recurring[], credit: CreditLine[], today: string, days = 30): UpcomingItem[] {
  const end = addDaysISO(today, days)
  const out: UpcomingItem[] = []
  for (const r of recurring) {
    if (!r.active) continue
    let d = r.next_date, guard = 0
    while (d <= end && guard++ < 60) {
      out.push({ key: `${r.id}:${d}`, date: d, name: r.name, amount: r.amount, currency: r.currency, direction: r.direction, kind: 'recurring', overdue: d < today, recurring: r, categoryId: r.category_id })
      d = nextAfter(r.start_date, r.frequency, d)
    }
  }
  for (const c of credit) {
    if (c.remainingDue > 0 && c.dueDate && c.dueDate <= end) {
      out.push({ key: `credit:${c.account.id}`, date: c.dueDate, name: c.account.name, amount: c.remainingDue, currency: c.account.currency, direction: 'transfer', kind: 'credit', overdue: c.dueDate < today })
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name)))
}

/** Rough monthly cost of a series in its own currency (weekly = 52/12 a month). */
export function monthlyEquivalent(r: Pick<Recurring, 'amount' | 'frequency'>): number {
  const f = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[r.frequency]
  return Math.round(r.amount * f * 100) / 100
}
