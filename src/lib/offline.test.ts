import { describe, expect, it } from 'vitest'
import { makeOfflineStore, overlay, type Queued } from './offline'
import { memoryKV } from './kv'
import type { DataStore } from './store'
import type { Transaction } from './types'

const tx = (id: string, date: string, amount = 10): Transaction => ({
  id, account_id: 'a', direction: 'expense', to_account_id: null, category_id: 'c', member_user_id: null, txn_date: date,
  amount, currency: 'CAD', fx_rate: 1, merchant: null, note: null, source: 'manual', status: 'confirmed',
})

/** A fake server: a table of transactions, inserts ignore a repeated id (like the real upsert), and it can be "unplugged". */
function fakeServer() {
  const rows: Transaction[] = []
  const s = { down: false, calls: 0, refuse: null as string | null, rows }
  const net = () => { if (s.down) throw new Error('TypeError: Failed to fetch') }
  const store = {
    mode: 'supabase',
    transactions: async () => { net(); return rows.map((r) => ({ ...r })) },
    addTransaction: async (t: Transaction) => {
      net(); s.calls++
      if (s.refuse) throw new Error(s.refuse)
      if (!rows.some((r) => r.id === t.id)) rows.push({ ...t })
    },
    updateTransaction: async (id: string, p: Partial<Transaction>) => { net(); const r = rows.find((x) => x.id === id); if (r) Object.assign(r, p) },
    deleteTransaction: async (id: string) => { net(); const i = rows.findIndex((x) => x.id === id); if (i >= 0) rows.splice(i, 1) },
  } as unknown as DataStore
  return { s, store }
}

function setup() {
  const srv = fakeServer()
  let online = true
  let n = 0
  const off = makeOfflineStore(srv.store, { kv: memoryKV(), userId: 'u1', isOnline: () => online, newId: () => `id${++n}` })
  return { ...srv, off, setOnline: (v: boolean) => { online = v; srv.s.down = !v } }
}

describe('overlay', () => {
  it('adds, updates and deletes queued rows on top of the server copy', () => {
    const q: Queued[] = [
      { qid: '1', at: '', op: { kind: 'add', table: 'transactions', id: 'n', row: tx('n', '2026-12-10') as unknown as Record<string, unknown> } },
      { qid: '2', at: '', op: { kind: 'update', table: 'transactions', id: 'x', patch: { amount: 99 } } },
      { qid: '3', at: '', op: { kind: 'delete', table: 'transactions', id: 'y' } },
    ]
    const out = overlay('transactions', [tx('x', '2026-12-01'), tx('y', '2026-12-02')], q)
    expect(out.map((t) => t.id)).toEqual(['n', 'x'])
    expect(out[1].amount).toBe(99)
  })
  it('does not show an entry twice when the server already has it', () => {
    const q: Queued[] = [{ qid: '1', at: '', op: { kind: 'add', table: 'transactions', id: 'n', row: tx('n', '2026-12-10') as unknown as Record<string, unknown> } }]
    expect(overlay('transactions', [tx('n', '2026-12-10')], q)).toHaveLength(1)
  })
  it('budgets replace the same category and month', () => {
    const q: Queued[] = [{ qid: '1', at: '', op: { kind: 'budget', budget: { category_id: 'c', month: '2026-12-01', amount: 300 } } }]
    expect(overlay('budgets', [{ category_id: 'c', month: '2026-12-01', amount: 100 }], q)).toEqual([{ category_id: 'c', month: '2026-12-01', amount: 300 }])
  })
  it('learned categories: change and forget', () => {
    const q: Queued[] = [
      { qid: '1', at: '', op: { kind: 'rule', rule: { pattern: 'sobeys', category_id: 'home' } } },
      { qid: '2', at: '', op: { kind: 'ruleDelete', pattern: 'costco' } },
    ]
    expect(overlay('rules', [{ pattern: 'sobeys', category_id: 'groc' }, { pattern: 'costco', category_id: 'groc' }], q)).toEqual([{ pattern: 'sobeys', category_id: 'home' }])
  })
  it('savings goals are queued like other rows', () => {
    const q: Queued[] = [{ qid: '1', at: '', op: { kind: 'update', table: 'goals', id: 'g', patch: { saved_amount: 500 } } }]
    expect(overlay('goals', [{ id: 'g', saved_amount: 100 }], q)).toEqual([{ id: 'g', saved_amount: 500 }])
  })
})

describe('offline store', () => {
  it('saves straight to the server when online', async () => {
    const { off, s } = setup()
    await off.addTransaction(tx('t1', '2026-12-10'))
    expect(s.rows).toHaveLength(1)
    expect(off.sync.status().pending).toBe(0)
  })

  it('the same entry sent twice (double tap / retry) is stored once', async () => {
    const { off, s } = setup()
    const t = tx('same', '2026-12-10')
    await Promise.all([off.addTransaction(t), off.addTransaction(t), off.addTransaction(t)])
    expect(s.calls).toBe(3)
    expect(s.rows).toHaveLength(1)
  })

  it('offline: keeps entries on the phone, shows them, and sends them when back online', async () => {
    const { off, s, setOnline } = setup()
    await off.addTransaction(tx('old', '2026-12-01'))
    expect((await off.transactions()).map((t) => t.id)).toEqual(['old']) // copy saved on the phone
    setOnline(false)
    await off.addTransaction(tx('new', '2026-12-10', 25))
    await off.updateTransaction('old', { amount: 7 })
    expect(s.rows).toHaveLength(1)
    expect(off.sync.status().pending).toBe(2)
    const shown = await off.transactions()
    expect(shown.map((t) => [t.id, t.amount])).toEqual([['new', 25], ['old', 7]])
    setOnline(true)
    await off.sync.syncNow()
    expect(off.sync.status().pending).toBe(0)
    expect(s.rows.map((t) => [t.id, t.amount]).sort()).toEqual([['new', 25], ['old', 7]])
  })

  it('a lost connection in the middle of a save does not lose or double the entry', async () => {
    const { off, s, setOnline } = setup()
    s.down = true // browser thinks it is online, but the request fails
    await off.addTransaction(tx('t', '2026-12-10'))
    expect(off.sync.status().pending).toBe(1)
    expect(off.sync.status().online).toBe(false)
    setOnline(true)
    await off.sync.syncNow()
    await off.sync.syncNow()
    expect(s.rows).toHaveLength(1)
  })

  it('a change the server refuses is reported and does not block the queue', async () => {
    const { off, s } = setup()
    s.refuse = 'needs_migration_7'
    await expect(off.addTransaction(tx('bad', '2026-12-10'))).rejects.toThrow('needs_migration_7')
    s.refuse = null
    await off.addTransaction(tx('good', '2026-12-10'))
    expect(s.rows.map((r) => r.id)).toEqual(['good'])
    expect(off.sync.status().pending).toBe(0)
  })

  it('no copy on the phone yet and offline: clear message', async () => {
    const { off, setOnline } = setup()
    setOnline(false)
    await expect(off.transactions()).rejects.toThrow(/internet/)
  })
})

describe('slow connection', () => {
  const never = () => new Promise<never>(() => {})
  it('saving goes on after a short wait and the entry stays in the queue', async () => {
    const { store } = fakeServer()
    const slow = { ...store, addTransaction: never } as unknown as DataStore
    const off = makeOfflineStore(slow, { kv: memoryKV(), userId: 'u1', isOnline: () => true, writeWait: 20 })
    await off.addTransaction(tx('a', '2026-12-28'))
    expect(off.sync.status().pending).toBe(1)
    expect((await off.transactions()).map((t) => t.id)).toEqual(['a'])
  })
  it('reading shows the copy on the phone when the server does not answer', async () => {
    const { s, store } = fakeServer()
    s.rows.push(tx('a', '2026-12-28'))
    let hang = false
    const slow = { ...store, transactions: () => (hang ? never() : store.transactions()) } as unknown as DataStore
    const off = makeOfflineStore(slow, { kv: memoryKV(), userId: 'u1', isOnline: () => true, readWait: 20 })
    await off.transactions()
    hang = true
    expect(await off.transactions()).toHaveLength(1)
    expect(off.sync.status().online).toBe(false)
  })
})
