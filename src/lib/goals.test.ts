import { describe, it, expect } from 'vitest'
import { goalProgress, goalsPerMonth, monthsUntil } from './goals'
import type { Account, Goal } from './types'

const g = (o: Partial<Goal> = {}): Goal => ({ id: 'g', name: 'Trip', icon: null, color: null, target_amount: 3000, saved_amount: 900, account_id: null, target_date: '2027-06-30', archived: false, sort: 1, ...o })

describe('savings goals', () => {
  it('counts months including this one', () => {
    expect(monthsUntil('2026-12-18', '2027-06-30')).toBe(7)
    expect(monthsUntil('2026-12-18', '2026-12-31')).toBe(1)
  })
  it('works out progress and the monthly amount', () => {
    expect(goalProgress(g(), '2026-12-18')).toMatchObject({ saved: 900, left: 2100, pct: 30, done: false, monthsLeft: 7, perMonth: 300, overdue: false })
    expect(goalProgress(g({ target_date: null }), '2026-12-18')).toMatchObject({ perMonth: null, monthsLeft: null })
    expect(goalProgress(g({ saved_amount: 3200 }), '2026-12-18')).toMatchObject({ done: true, pct: 100, perMonth: 0, left: 0 })
    expect(goalProgress(g({ target_date: '2026-10-01' }), '2026-12-18')).toMatchObject({ overdue: true, monthsLeft: 1, perMonth: 2100 })
  })
  it('uses a linked savings account balance', () => {
    const acc: Account = { id: 's', name: 'Savings', kind: 'savings', institution: null, last4: null, currency: 'CAD', owner_user_id: null, opening_balance: 1500, opening_date: '2026-01-01', credit_limit: null, interest_rate: null, payment_day: null, min_payment: null, installment_amount: null, installments_total: null, promo_end_date: null, archived: false }
    expect(goalProgress(g({ account_id: 's' }), '2026-12-18', [acc], []).saved).toBe(1500)
    expect(goalsPerMonth([g(), g({ id: 'b', archived: true })], '2026-12-18')).toBe(300)
  })
})
