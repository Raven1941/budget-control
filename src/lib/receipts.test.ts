import { describe, it, expect } from 'vitest'
import { normalizeScan, categoryFromHint, accountFromLast4, findMatchingTransaction, receiptMatches } from './receipts'
import type { Category, Receipt, Transaction } from './types'

describe('normalizeScan', () => {
  it('cleans AI output', () => {
    const r = normalizeScan({ doc_type: 'nonsense', merchant: '  Sobeys ', purchase_date: '2026-13-45', purchase_time: '9:05', currency: 'cad',
      total: '18,53', tax: -2.17, card_last4: '**** 1234', items: [{ name: 'Milk', total: 6.49 }, { name: '' }, 'junk'] })
    expect(r).toMatchObject({ doc_type: 'receipt', merchant: 'Sobeys', purchase_date: null, purchase_time: '09:05', currency: 'CAD', total: 18.53, tax: 2.17, card_last4: '1234' })
    expect(r.items).toEqual([{ name: 'Milk', quantity: null, unit_price: null, total: 6.49, category: null }])
    expect(normalizeScan(null).items).toEqual([])
  })
})

const cats: Category[] = [
  { id: 'g', name_en: 'Groceries', name_ru: 'Продукты', kind: 'expense', sort: 1, archived: false },
  { id: 'h', name_en: 'Health and pharmacy', name_ru: 'Здоровье и аптека', kind: 'expense', sort: 2, archived: false },
]
const tx = (o: Partial<Transaction>): Transaction => ({ id: 't', account_id: 'a', direction: 'expense', to_account_id: null, category_id: null, member_user_id: null,
  txn_date: '2026-12-06', amount: 18.53, currency: 'CAD', fx_rate: 1, merchant: null, note: null, source: 'cibc_email', status: 'review', ...o })

describe('matching helpers', () => {
  it('maps hints, cards and transactions', () => {
    expect(categoryFromHint('groceries', cats)).toBe('g')
    expect(categoryFromHint('Аптека', cats)).toBeNull()
    expect(categoryFromHint('Health', cats)).toBe('h')
    expect(accountFromLast4('1234', [{ id: 'visa', last4: '1234', archived: false } as never])).toBe('visa')
    const list = [tx({ id: 'far', txn_date: '2026-12-01' }), tx({ id: 'other', merchant: 'Costco' }), tx({ id: 'hit', merchant: 'SOBEYS #123', txn_date: '2026-12-07' }), tx({ id: 'amt', amount: 18.6 })]
    expect(findMatchingTransaction({ total: 18.53, purchase_date: '2026-12-06', merchant: 'Sobeys' }, list, new Set())?.id).toBe('hit')
    expect(findMatchingTransaction({ total: 18.53, purchase_date: '2026-12-06', merchant: 'Sobeys' }, list, new Set(['hit']))?.id).toBe('other')
    expect(findMatchingTransaction({ total: null, purchase_date: null, merchant: null }, list, new Set())).toBeNull()
  })
  it('searches receipts by store, item, amount and date', () => {
    const r = { merchant: 'Costco', address: 'Dartmouth', note: null, purchase_date: '2026-12-07', total: 214.67, payment_method: 'visa', card_last4: '1234', items: [{ name: 'Kirkland Paper Towels' }] } as unknown as Receipt
    expect(receiptMatches(r, 'costco paper')).toBe(true)
    expect(receiptMatches(r, '214,67')).toBe(true)
    expect(receiptMatches(r, '2026-12')).toBe(true)
    expect(receiptMatches(r, 'sobeys')).toBe(false)
  })
})
