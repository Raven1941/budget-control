import { describe, expect, it } from 'vitest'
import { barColor } from './theme'

describe('barColor', () => {
  it('matches the Ocean Glass background in both modes', () => {
    expect(barColor('glass', false)).toBe('#EAF1F3')
    expect(barColor('glass', true)).toBe('#060A10')
  })
  it('keeps the classic colours', () => {
    expect(barColor('classic', false)).toBe('#F2F4F7')
    expect(barColor('classic', true)).toBe('#0A0E13')
  })
})
