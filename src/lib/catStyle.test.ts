import { describe, expect, it } from 'vitest'
import { catStyle, autoStyle } from './catStyle'

describe('catStyle', () => {
  it('uses automatic style from the English name', () => {
    expect(catStyle({ name_en: 'Groceries' }).emoji).toBe('🛒')
  })
  it('prefers the chosen emoji and colour', () => {
    expect(catStyle({ name_en: 'Groceries', icon: '🎣', color: '#123456' })).toEqual({ emoji: '🎣', color: '#123456' })
  })
  it('falls back per field when only one is chosen', () => {
    expect(catStyle({ name_en: 'Fishing', color: '#111111' })).toEqual({ emoji: autoStyle('Fishing').emoji, color: '#111111' })
  })
  it('handles a missing category', () => {
    expect(catStyle(null).emoji).toBe('↔️')
  })
})
