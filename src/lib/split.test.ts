import { describe, it, expect } from 'vitest'
import { txParts, amountIn, remaining, finishSplit, splitFields, splitFromItems, normSplits } from './split'
import type { Category } from './types'

const cat = (id: string, en: string, ru = en): Category => ({ id, name_en: en, name_ru: ru, kind: 'expense', sort: 1, archived: false })
const cats = [cat('g', 'Groceries', 'Продукты'), cat('h', 'Household', 'Для дома'), cat('a', 'Alcohol')]

describe('split expenses', () => {
  it('counts only the filtered category share of a split bill', () => {
    const costco = { amount: 302.64, category_id: 'g', splits: [{ category_id: 'g', amount: 236.03 }, { category_id: 'h', amount: 35.39 }, { category_id: 'a', amount: 30.18 }, { category_id: 'o', amount: 1.04 }] }
    expect(amountIn(costco, 'o')).toBe(1.04)
    expect(amountIn(costco, 'g')).toBe(236.03)
    expect(amountIn(costco, '')).toBe(302.64)
    expect(amountIn({ amount: 10, category_id: 'g', splits: null }, 'g')).toBe(10)
    expect(amountIn({ amount: 10, category_id: 'g', splits: null }, 'h')).toBe(0)
  })
  it('a normal transaction is one part', () => {
    expect(txParts({ amount: 10, category_id: 'g', splits: null })).toEqual([{ category_id: 'g', amount: 10 }])
    expect(txParts({ amount: 10, category_id: null })).toEqual([])
    expect(txParts({ amount: 95, category_id: 'g', splits: [{ category_id: 'g', amount: 60 }, { category_id: 'h', amount: 35 }] })).toHaveLength(2)
  })
  it('shows what is left to assign', () => {
    expect(remaining(95, [{ category_id: 'g', amount: '60' }, { category_id: 'h', amount: '20,5' }])).toBe(14.5)
    expect(remaining(10, [{ category_id: 'g', amount: '12' }])).toBe(-2)
  })
  it('checks and merges lines', () => {
    expect(finishSplit(95, [{ category_id: 'g', amount: '60' }, { category_id: '', amount: '35' }])).toEqual({ error: 'split_category' })
    expect(finishSplit(95, [{ category_id: 'g', amount: '60' }, { category_id: 'h', amount: '30' }])).toEqual({ error: 'split_sum' })
    expect(finishSplit(95, [{ category_id: 'g', amount: '95' }, { category_id: 'h', amount: '0' }])).toEqual({ error: 'split_amount' })
    const r = finishSplit(95, [{ category_id: 'h', amount: '20' }, { category_id: 'g', amount: '60' }, { category_id: 'h', amount: '15' }, { category_id: '', amount: '' }])
    expect(r).toEqual({ parts: [{ category_id: 'g', amount: 60 }, { category_id: 'h', amount: 35 }] })
    expect(splitFields([{ category_id: 'g', amount: 95 }])).toEqual({ category_id: 'g', splits: null })
  })
  it('suggests a split from receipt items, tax shared so it adds up', () => {
    const lines = splitFromItems([
      { name: 'Milk', quantity: 1, unit_price: null, total: 6 },
      { name: 'Bread', quantity: 1, unit_price: null, total: 4 },
      { name: 'Detergent', quantity: 1, unit_price: null, total: 10, category: 'household' },
    ], 21.5, cats, 'g')
    expect(lines).toEqual([{ category_id: 'g', amount: '10.75' }, { category_id: 'h', amount: '10.75' }])
    const odd = splitFromItems([{ name: 'a', quantity: null, unit_price: null, total: 1, category: 'Groceries' }, { name: 'b', quantity: null, unit_price: null, total: 1, category: 'Alcohol' }, { name: 'c', quantity: null, unit_price: null, total: 1, category: 'Household' }], 3.13, cats, null)!
    expect(odd.reduce((s, l) => s + Number(l.amount), 0)).toBeCloseTo(3.13, 5)
  })
  it('does not suggest a split for one category or unreliable items', () => {
    expect(splitFromItems([{ name: 'Milk', quantity: 1, unit_price: null, total: 6, category: 'Groceries' }], 6, cats, null)).toBeNull()
    expect(splitFromItems([{ name: 'a', quantity: null, unit_price: null, total: 1, category: 'Groceries' }, { name: 'b', quantity: null, unit_price: null, total: 1, category: 'Alcohol' }], 50, cats, null)).toBeNull()
  })
  it('reads splits from the database', () => {
    expect(normSplits([{ category_id: 'g', amount: '1.5' }, { category_id: 'h', amount: 2 }])).toEqual([{ category_id: 'g', amount: 1.5 }, { category_id: 'h', amount: 2 }])
    expect(normSplits(null)).toBeNull()
    expect(normSplits([{ category_id: 'g', amount: 1 }])).toBeNull()
  })
})

describe('donut grouping', () => {
  it('passes the grouped categories to the rest slice', async () => {
    const { topAndOther } = await import('./budget')
    const items = [5, 4, 3, 2, 1, 1].map((value, i) => ({ k: String(i), value }))
    const out = topAndOther(items, 4, (sum, rest) => ({ k: `rest${rest.length}`, value: sum }))
    expect(out).toHaveLength(5)
    expect(out[4]).toEqual({ k: 'rest2', value: 2 })
  })
})
