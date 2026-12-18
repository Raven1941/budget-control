import { describe, expect, it } from 'vitest'
import { catStyle, autoStyle } from './catStyle'

describe('catStyle', () => {
  it('uses the automatic line icon from the English name', () => {
    expect(catStyle({ name_en: 'Groceries' })).toMatchObject({ emoji: null, icon: 'groceries' })
  })
  it('gives Housing and Household different icons', () => {
    expect(autoStyle('Housing').icon).toBe('housing')
    expect(autoStyle('Household').icon).toBe('household')
  })
  it('gives every default category its own icon', () => {
    const names = ['Housing', 'Utilities', 'Phone and internet', 'Groceries', 'Transport and fuel', 'Kids and school', 'Health and pharmacy',
      'Eating out', 'Household', 'Clothing', 'Entertainment', 'Insurance', 'Gifts', 'Other', 'Salary', 'Other income', 'Interest and fees']
    const icons = names.map((n) => autoStyle(n).icon)
    expect(new Set(icons).size).toBe(names.length)
  })
  it('prefers the chosen emoji and colour', () => {
    expect(catStyle({ name_en: 'Groceries', icon: '🎣', color: '#123456' })).toEqual({ emoji: '🎣', icon: 'groceries', color: '#123456' })
  })
  it('falls back per field when only one is chosen', () => {
    expect(catStyle({ name_en: 'Fishing', color: '#111111' })).toEqual({ emoji: null, icon: 'other', color: '#111111' })
  })
  it('handles a missing category', () => {
    expect(catStyle(null).icon).toBe('transfer')
    expect(catStyle(undefined).icon).toBe('other')
  })
})
