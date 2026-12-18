import { describe, it, expect } from 'vitest'
import { computeAlerts, DEFAULT_PREFS, markSeen, unseen } from './alerts'
import { summarizeMonth } from './budget'
import type { Account, Category, Recurring, Transaction } from './types'

const chq: Account = { id: 'chq', name: 'Chequing', kind: 'chequing', institution: null, last4: null, currency: 'CAD', owner_user_id: null, opening_balance: 1000, opening_date: '2026-01-01', credit_limit: null, interest_rate: null, payment_day: null, min_payment: null, installment_amount: null, installments_total: null, promo_end_date: null, archived: false }
const visa: Account = { ...chq, id: 'visa', name: 'Visa', kind: 'credit_card', opening_balance: 500, min_payment: 40, payment_day: 20 }
const cats: Category[] = [
  { id: 'groc', name_en: 'Groceries', name_ru: 'Продукты', kind: 'expense', sort: 1, archived: false },
  { id: 'eat', name_en: 'Eating out', name_ru: 'Кафе', kind: 'expense', sort: 2, archived: false },
]
const tx = (o: Partial<Transaction>): Transaction => ({ id: 't' + Math.random(), account_id: 'chq', direction: 'expense', to_account_id: null, category_id: 'groc', member_user_id: 'partner', txn_date: '2026-12-17', amount: 10, currency: 'CAD', fx_rate: 1, merchant: 'Sobeys', note: null, source: 'manual', status: 'confirmed', ...o })
const rent: Recurring = { id: 'rent', name: 'Rent', direction: 'expense', account_id: 'chq', to_account_id: null, category_id: null, amount: 1950, currency: 'CAD', frequency: 'monthly', start_date: '2026-01-01', next_date: '2026-12-19', active: true }
const pay: Recurring = { ...rent, id: 'pay', name: 'Pay', direction: 'income', next_date: '2026-12-18' }
const txns = [tx({ amount: 450, id: 'big' }), tx({ amount: 300, member_user_id: 'me', id: 'mine' }), tx({ amount: 85, category_id: 'eat' }), tx({ amount: 900, txn_date: '2026-12-01', id: 'old' })]
const today = '2026-12-18'
const summary = summarizeMonth({ month: '2026-12-01', today, accounts: [chq, visa], categories: cats, transactions: txns,
  budgets: [{ category_id: 'groc', month: '2026-12-01', amount: 1500 }, { category_id: 'eat', month: '2026-12-01', amount: 100 }] })

describe('alerts', () => {
  const a = computeAlerts({ today, prefs: DEFAULT_PREFS, summary, recurring: [rent, pay], transactions: txns, myUserId: 'me' })
  it('finds bills due soon, budgets almost used or over, and large spending by others', () => {
    const keys = a.map((x) => x.key)
    expect(keys).toContain('bill:rent:2026-12-19')
    expect(keys).toContain('bill:credit:visa:2026-12-20')
    expect(keys.some((k) => k.startsWith('bill:pay'))).toBe(false)
    expect(keys).toContain('budget_over:groc:2026-12')
    expect(keys).toContain('budget_warn:eat:2026-12')
    expect(keys).toContain('large:big')
    expect(keys).not.toContain('large:mine')
    expect(keys).not.toContain('large:old')
  })
  it('respects the settings', () => {
    const b = computeAlerts({ today, prefs: { ...DEFAULT_PREFS, bills: false, largeAmount: 500 }, summary, recurring: [rent], transactions: txns })
    expect(b.some((x) => x.kind === 'bill' || x.kind === 'large')).toBe(false)
  })
  it('shows each alert once', () => {
    const seen = markSeen({ 'old:key': '2026-09-01' }, a.slice(0, 2), today)
    expect(seen['old:key']).toBeUndefined()
    expect(unseen(a, seen)).toHaveLength(a.length - 2)
  })
})
