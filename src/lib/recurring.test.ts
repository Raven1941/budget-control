import { describe, it, expect } from 'vitest'
import { occurrence, nextAfter, firstOnOrAfter, upcoming, monthlyEquivalent } from './recurring'
import type { Recurring } from './types'

const r = (o: Partial<Recurring>): Recurring => ({
  id: 'r', name: 'Rent', direction: 'expense', account_id: 'a', to_account_id: null, category_id: 'c', amount: 100, currency: 'CAD',
  frequency: 'monthly', start_date: '2026-01-31', next_date: '2026-01-31', active: true, ...o,
})

describe('recurring dates', () => {
  it('keeps the start day across short months', () => {
    expect(occurrence('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
    expect(occurrence('2026-01-31', 'monthly', 2)).toBe('2026-03-31')
    expect(occurrence('2024-02-29', 'yearly', 1)).toBe('2025-02-28')
    expect(occurrence('2026-11-30', 'quarterly', 1)).toBe('2027-02-28')
  })
  it('steps weeks across month and year ends', () => {
    expect(occurrence('2026-12-25', 'weekly', 1)).toBe('2027-01-01')
    expect(occurrence('2026-12-04', 'biweekly', 2)).toBe('2027-01-01')
  })
  it('finds the next date strictly after a date', () => {
    expect(nextAfter('2026-01-31', 'monthly', '2026-02-28')).toBe('2026-03-31')
    expect(nextAfter('2026-01-15', 'monthly', '2026-12-08')).toBe('2026-12-15')
    expect(nextAfter('2026-01-15', 'monthly', '2026-12-15')).toBe('2027-01-15')
    expect(nextAfter('2026-12-04', 'biweekly', '2026-12-04')).toBe('2026-12-18')
    expect(firstOnOrAfter('2026-01-15', 'monthly', '2026-12-15')).toBe('2026-12-15')
    expect(firstOnOrAfter('2027-03-01', 'monthly', '2026-12-15')).toBe('2027-03-01')
  })
})

describe('upcoming', () => {
  it('lists overdue and every occurrence in the window, sorted, skipping paused', () => {
    const list = upcoming([
      r({ id: 'rent', start_date: '2026-01-01', next_date: '2026-12-01' }),
      r({ id: 'pay', name: 'Salary', direction: 'income', frequency: 'biweekly', start_date: '2026-12-04', next_date: '2026-12-18' }),
      r({ id: 'off', active: false, next_date: '2026-12-10' }),
    ], [], '2026-12-08', 30)
    expect(list.map((x) => `${x.name}@${x.date}${x.overdue ? '!' : ''}`)).toEqual([
      'Rent@2026-12-01!', 'Salary@2026-12-18', 'Rent@2027-01-01', 'Salary@2027-01-01',
    ])
  })
  it('monthly equivalent', () => {
    expect(monthlyEquivalent({ amount: 120, frequency: 'yearly' })).toBe(10)
    expect(monthlyEquivalent({ amount: 100, frequency: 'biweekly' })).toBe(216.67)
  })
})
