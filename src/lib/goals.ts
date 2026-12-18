import { accountBalance } from './budget'
import { round2 } from './money'
import type { Account, Goal, Transaction } from './types'

export interface GoalProgress {
  saved: number
  left: number
  pct: number            // 0..100
  done: boolean
  /** Whole months from today to the target date (at least 1), null without a date. */
  monthsLeft: number | null
  /** What to put aside each month to reach the target on time; null without a date. */
  perMonth: number | null
  overdue: boolean       // the date has passed and the goal is not reached
}

/** Months from `today` to `date`, counting the current month: Dec 18 -> Jun 30 = 7 (Dec..Jun). */
export function monthsUntil(today: string, date: string): number {
  const [y1, m1] = today.split('-').map(Number)
  const [y2, m2] = date.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1) + 1
}

export function goalProgress(g: Goal, today: string, accounts: Account[] = [], txns: Transaction[] = []): GoalProgress {
  const acc = g.account_id ? accounts.find((a) => a.id === g.account_id) : undefined
  const saved = round2(Math.max(0, acc ? accountBalance(acc, txns, today) : g.saved_amount))
  const left = round2(Math.max(0, g.target_amount - saved))
  const pct = g.target_amount > 0 ? Math.min(100, (saved / g.target_amount) * 100) : 0
  const done = left <= 0.004
  let monthsLeft: number | null = null, perMonth: number | null = null, overdue = false
  if (g.target_date) {
    const n = monthsUntil(today, g.target_date)
    overdue = !done && g.target_date < today
    monthsLeft = Math.max(1, n)
    perMonth = done ? 0 : round2(left / monthsLeft)
  }
  return { saved, left, pct, done, monthsLeft, perMonth, overdue }
}

/** Monthly amount all active goals with a date need together. */
export function goalsPerMonth(goals: Goal[], today: string, accounts: Account[] = [], txns: Transaction[] = []): number {
  return round2(goals.filter((g) => !g.archived).reduce((s, g) => s + (goalProgress(g, today, accounts, txns).perMonth ?? 0), 0))
}
