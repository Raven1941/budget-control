import { expect, it } from 'vitest'
import { allRows } from './supabaseStore'
import { parseAmount } from './split'

it('reads every page, also past the 1000-row limit', async () => {
  const all = Array.from({ length: 2300 }, (_, i) => i)
  const got = await allRows<number>(async (from, to) => ({ data: all.slice(from, to + 1), error: null }))
  expect(got).toEqual(all)
})
it('reads amounts in both writing styles', () => {
  for (const [s, n] of [['12.50', 12.5], ['12,50', 12.5], ['1,234.56', 1234.56], ['1 234,56', 1234.56], ['1.234,56', 1234.56], ['1,234', 1234], ['$20', 20], ['abc', 0], ['', 0]] as const) expect(parseAmount(s)).toBe(n)
})
