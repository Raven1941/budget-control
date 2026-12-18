import { upcoming, addDaysISO } from './recurring'
import { round2 } from './money'
import type { MonthSummary } from './budget'
import type { Recurring, Transaction } from './types'

/*
 * Alerts for the phone: a bill is due soon, a budget is almost used or over, a large expense was made.
 * The same rules run in two places:
 *   - in the app (this file), shown in the bell list and as phone notifications while the app is open
 *     or was opened recently;
 *   - on the server (migration 0009, function alerts_due + edge function send-alerts), sent as push
 *     notifications when the app is closed.
 * Each alert has a fixed key, so it is shown only once.
 */

export interface NotifyPrefs {
  bills: boolean
  /** Days before the due date. */
  billDays: number
  budgets: boolean
  large: boolean
  /** In CAD. */
  largeAmount: number
}
export const DEFAULT_PREFS: NotifyPrefs = { bills: true, billDays: 2, budgets: true, large: true, largeAmount: 200 }

export type AlertKind = 'bill' | 'budget_warn' | 'budget_over' | 'large'
export interface Alert {
  key: string
  kind: AlertKind
  /** Bill: name; budget: category id; large: merchant. */
  subject: string
  amount: number
  currency: string
  /** Bill due date, or the expense date. */
  date: string
  /** Budget: share used, %. */
  pct?: number
  url: string
  /** Higher = shown first. */
  rank: number
}

export function computeAlerts(input: {
  today: string
  prefs: NotifyPrefs
  /** Summary of the current month. */
  summary: MonthSummary | null
  recurring: Recurring[]
  transactions: Transaction[]
  /** Your own typed entries are not announced to you. */
  myUserId?: string | null
}): Alert[] {
  const { today, prefs, summary, recurring, transactions, myUserId } = input
  const out: Alert[] = []
  if (prefs.bills && summary) {
    const end = addDaysISO(today, Math.max(0, prefs.billDays))
    for (const x of upcoming(recurring, summary.credit, today, Math.max(0, prefs.billDays))) {
      if (x.direction === 'income' || x.date > end) continue
      out.push({ key: `bill:${x.kind === 'credit' ? x.key : x.recurring?.id}:${x.date}`, kind: 'bill', subject: x.name, amount: x.amount, currency: x.currency, date: x.date, url: '/bills', rank: x.overdue ? 90 : 70 })
    }
  }
  if (prefs.budgets && summary && summary.month.slice(0, 7) === today.slice(0, 7)) {
    for (const l of summary.categories) {
      if (l.limit <= 0) continue
      const month = summary.month.slice(0, 7)
      if (l.over) out.push({ key: `budget_over:${l.category.id}:${month}`, kind: 'budget_over', subject: l.category.id, amount: round2(l.spent - l.limit), currency: 'CAD', date: today, pct: l.pct, url: '/budgets', rank: 80 })
      else if (l.warn) out.push({ key: `budget_warn:${l.category.id}:${month}`, kind: 'budget_warn', subject: l.category.id, amount: round2(l.limit - l.spent), currency: 'CAD', date: today, pct: l.pct, url: '/budgets', rank: 60 })
    }
  }
  if (prefs.large && prefs.largeAmount > 0) {
    const since = addDaysISO(today, -3)
    for (const t of transactions) {
      if (t.direction !== 'expense' || t.txn_date < since || t.txn_date > today) continue
      if (t.amount * (t.fx_rate || 1) < prefs.largeAmount) continue
      if (myUserId && t.member_user_id === myUserId && t.source === 'manual') continue
      out.push({ key: `large:${t.id}`, kind: 'large', subject: t.merchant ?? '', amount: t.amount, currency: t.currency, date: t.txn_date, url: `/activity`, rank: 50 })
    }
  }
  return out.sort((a, b) => b.rank - a.rank || (a.date < b.date ? -1 : 1))
}

/** Keys of alerts already shown on this phone, kept for 60 days. */
export function unseen(alerts: Alert[], seen: Record<string, string>): Alert[] {
  return alerts.filter((a) => !seen[a.key])
}
export function markSeen(seen: Record<string, string>, alerts: Alert[], today: string): Record<string, string> {
  const keep = addDaysISO(today, -60)
  const next: Record<string, string> = {}
  for (const [k, d] of Object.entries(seen)) if (d >= keep) next[k] = d
  for (const a of alerts) next[a.key] = today
  return next
}
