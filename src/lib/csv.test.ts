import { describe, it, expect } from 'vitest'
import { transactionsCsv } from './csv'
import { monthTrend } from './budget'
import type { Transaction } from './types'

const tx = (o: Partial<Transaction>): Transaction => ({
  id: 'x', account_id: 'a', direction: 'expense', to_account_id: null, category_id: 'c', member_user_id: null, txn_date: '2026-12-03',
  amount: 10, currency: 'CAD', fx_rate: 1, merchant: 'Shop', note: null, source: 'manual', status: 'confirmed', ...o,
})

describe('transactionsCsv', () => {
  it('quotes commas and quotes, signs expenses negative', () => {
    const csv = transactionsCsv([tx({ merchant: 'Tim "Hortons", Halifax', amount: 4.5 })], {
      accounts: [{ id: 'a', name: 'Visa' } as never], categories: [{ id: 'c', name_en: 'Eating out', name_ru: 'Кафе' } as never], members: [], lang: 'ru',
    })
    const line = csv.split('\r\n')[1]
    expect(line).toBe('2026-12-03,expense,"Tim ""Hortons"", Halifax",Кафе,Visa,,-4.50,CAD,-4.50,,manual,confirmed,')
    expect(csv.startsWith('﻿')).toBe(true)
  })
})

describe('monthTrend', () => {
  it('sums 6 months, skips transfers, converts currency', () => {
    const r = monthTrend([
      tx({ txn_date: '2026-12-01', amount: 100 }),
      tx({ txn_date: '2026-11-15', amount: 10, currency: 'USD', fx_rate: 1.4 }),
      tx({ txn_date: '2026-11-16', direction: 'income', amount: 500 }),
      tx({ txn_date: '2026-11-17', direction: 'transfer', amount: 999 }),
      tx({ txn_date: '2026-05-01', amount: 7 }),
    ], '2026-12-01')
    expect(r).toHaveLength(6)
    expect(r[0].month).toBe('2026-07-01')
    expect(r[4]).toEqual({ month: '2026-11-01', income: 500, spent: 14 })
    expect(r[5].spent).toBe(100)
  })
})
