import { describe, expect, it } from 'vitest'
import { backupJson } from './backup'

describe('backupJson', () => {
  it('keeps every list and drops temporary picture links', () => {
    const json = JSON.parse(backupJson({
      household: null, members: [], accounts: [], budgets: [], rules: [], recurring: [], receipts: null,
      categories: [{ id: 'c1', name_en: 'Pets', image_url: 'blob:x' } as never],
      transactions: [{ id: 't1' } as never],
    }, new Date('2026-12-18T12:00:00Z')))
    expect(json.format).toBe(1)
    expect(json.exported_at).toBe('2026-12-18T12:00:00.000Z')
    expect(json.categories[0].image_url).toBeUndefined()
    expect(json.counts).toEqual({ transactions: 1, accounts: 0, receipts: 0 })
  })
})
