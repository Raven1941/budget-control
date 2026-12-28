import { describe, expect, it } from 'vitest'
import { opensKeyboard, pinnedShift } from './viewportGuard'

const ok = { pinnedBottom: 956, offsetTop: 0, fullHeight: 956, scale: 1 }
describe('pinnedShift', () => {
  it('is 0 on a healthy screen', () => expect(pinnedShift(ok)).toBe(0))
  it('page area stayed small after the keyboard', () => expect(pinnedShift({ ...ok, pinnedBottom: 585 })).toBe(371))
  it('page area stayed shifted after the keyboard', () => expect(pinnedShift({ ...ok, offsetTop: 371 })).toBe(371))
  it('in Safari only the shift counts, because its own bars change the height', () => {
    expect(pinnedShift({ ...ok, pinnedBottom: 800, fullHeight: null })).toBe(0)
    expect(pinnedShift({ ...ok, pinnedBottom: 800, offsetTop: 24, fullHeight: null })).toBe(24)
  })
  it('ignores a few pixels, a taller page area and pinch zoom', () => {
    expect(pinnedShift({ ...ok, offsetTop: 4 })).toBe(0)
    expect(pinnedShift({ ...ok, pinnedBottom: 1000 })).toBe(0)
    expect(pinnedShift({ ...ok, offsetTop: 300, scale: 2 })).toBe(0)
  })
})
describe('opensKeyboard', () => {
  it('text fields do, pickers and buttons do not', () => {
    expect(opensKeyboard({ tagName: 'INPUT', type: 'text' })).toBe(true)
    expect(opensKeyboard({ tagName: 'TEXTAREA' })).toBe(true)
    for (const type of ['checkbox', 'date', 'file', 'radio']) expect(opensKeyboard({ tagName: 'INPUT', type })).toBe(false)
    expect(opensKeyboard({ tagName: 'SELECT' })).toBe(false)
    expect(opensKeyboard(null)).toBe(false)
  })
})
