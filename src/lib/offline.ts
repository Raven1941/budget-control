import type { DataStore, Rule } from './store'
import type { KV } from './kv'
import type { Account, Budget, Category, Goal, Recurring, Transaction } from './types'

/*
 * Offline layer around the Supabase store.
 *  - Every list the app reads is kept on the phone (IndexedDB). With no connection the app shows that copy.
 *  - Every change goes into a queue on the phone first, then is sent to Supabase in order.
 *    No connection: it waits and is sent automatically when the phone is back online.
 *  - New rows get their id on the phone, and the database ignores a second insert with the same id.
 *    So a retry after a lost answer, or a second tap, can never create a duplicate.
 */

export type Table = 'transactions' | 'recurring' | 'accounts' | 'categories' | 'goals'
export type Op =
  | { kind: 'add'; table: Table; id: string; row: Record<string, unknown> }
  | { kind: 'update'; table: Table; id: string; patch: Record<string, unknown> }
  | { kind: 'delete'; table: Table; id: string }
  | { kind: 'budget'; budget: Budget }
  | { kind: 'rule'; rule: Rule }
  | { kind: 'ruleDelete'; pattern: string }
  | { kind: 'lang'; lang: 'en' | 'ru' }
export interface Queued { qid: string; at: string; op: Op }

export interface SyncStatus {
  online: boolean
  pending: number
  syncing: boolean
  /** Changes the server refused (not a connection problem). Shown to the user once. */
  failed: { at: string; message: string }[]
  /** When this phone last had fresh data from the server. */
  lastSync: string | null
}
export interface SyncApi {
  status(): SyncStatus
  subscribe(fn: (s: SyncStatus) => void): () => void
  syncNow(): Promise<void>
  clearFailed(): void
}

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|fetch failed|network error|err_internet|err_network|timed? ?out|aborterror|offline/i
const AUTH_RETRY = /jwt expired|invalid jwt|refresh token|not authenticated|401/i
export const isNetworkError = (e: unknown) => NETWORK.test(String((e as Error)?.message ?? e))
const isRetryable = (e: unknown) => isNetworkError(e) || AUTH_RETRY.test(String((e as Error)?.message ?? e))

const sortTx = (a: Transaction, b: Transaction) => (a.txn_date < b.txn_date ? 1 : a.txn_date > b.txn_date ? -1 : 0)

/** Show the queued changes on top of the copy from the server, so the screen matches what the user entered. */
export function overlay<T>(key: string, value: T, queue: Queued[]): T {
  if (value == null) return value
  if (key === 'budgets') {
    const list = [...(value as Budget[])]
    for (const { op } of queue) {
      if (op.kind !== 'budget') continue
      const i = list.findIndex((b) => b.category_id === op.budget.category_id && b.month === op.budget.month)
      if (i >= 0) list[i] = { ...list[i], amount: op.budget.amount }; else list.push({ ...op.budget })
    }
    return list as T
  }
  if (key === 'rules') {
    const list = [...(value as Rule[])]
    for (const { op } of queue) {
      if (op.kind === 'ruleDelete') { const j = list.findIndex((r) => r.pattern === op.pattern); if (j >= 0) list.splice(j, 1); continue }
      if (op.kind !== 'rule') continue
      const i = list.findIndex((r) => r.pattern === op.rule.pattern)
      if (i >= 0) list[i] = { ...op.rule }; else list.push({ ...op.rule })
    }
    return list as T
  }
  if (!['transactions', 'recurring', 'accounts', 'categories', 'goals'].includes(key)) return value
  let list = [...(value as { id: string }[])]
  for (const { op } of queue) {
    if (op.kind === 'add' && op.table === key) list = [...list.filter((x) => x.id !== op.id), { ...op.row, id: op.id } as { id: string }]
    else if (op.kind === 'update' && op.table === key) list = list.map((x) => (x.id === op.id ? { ...x, ...op.patch } : x))
    else if (op.kind === 'delete' && op.table === key) list = list.filter((x) => x.id !== op.id)
  }
  if (key === 'transactions') (list as unknown as Transaction[]).sort(sortTx)
  return list as T
}

const offlineMsg = () => {
  try { return localStorage.getItem('lang') === 'ru' ? 'Нужен интернет для этого действия' : 'This needs an internet connection' } catch { return 'This needs an internet connection' }
}

interface Opts {
  kv: KV
  userId: string
  /** Make sure the sign-in is fresh before sending (refreshes an expired token). */
  beforeSync?: () => Promise<unknown>
  isOnline?: () => boolean
  newId?: () => string
  /** Longest wait for a slow connection before going on with the copy on the phone, ms. */
  readWait?: number
  writeWait?: number
}

const SLOW = Symbol('slow')
/** The result of p, or SLOW after ms (p keeps running). */
async function within<T>(p: Promise<T>, ms: number): Promise<T | typeof SLOW> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([p, new Promise<typeof SLOW>((r) => { timer = setTimeout(() => r(SLOW), ms) })]) } finally { clearTimeout(timer) }
}

export function makeOfflineStore(inner: DataStore, o: Opts): DataStore & { sync: SyncApi } {
  const { kv } = o
  const k = (x: string) => `${o.userId}:${x}`
  const readWait = o.readWait ?? 12_000, writeWait = o.writeWait ?? 8_000
  const newId = o.newId ?? (() => crypto.randomUUID())
  const browserOnline = o.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))

  let queue: Queued[] = []
  let failed: SyncStatus['failed'] = []
  let lastSync: string | null = null
  let netDown = false
  let syncing = false
  const listeners = new Set<(s: SyncStatus) => void>()
  const failedById = new Map<string, Error>()

  const ready = (async () => {
    queue = (await kv.get<Queued[]>(k('queue'))) ?? []
    lastSync = (await kv.get<string>(k('lastSync'))) ?? null
  })()

  const online = () => browserOnline() && !netDown
  const status = (): SyncStatus => ({ online: online(), pending: queue.length, syncing, failed: [...failed], lastSync })
  const emit = () => { const s = status(); listeners.forEach((f) => f(s)) }
  const saveQueue = () => kv.set(k('queue'), queue)

  async function run(op: Op) {
    switch (op.kind) {
      case 'add':
        if (op.table === 'transactions') return inner.addTransaction({ ...(op.row as unknown as Transaction), id: op.id })
        if (op.table === 'recurring') return inner.addRecurring({ ...(op.row as unknown as Recurring), id: op.id })
        if (op.table === 'accounts') return inner.addAccount({ ...(op.row as unknown as Account), id: op.id })
        if (op.table === 'goals') return inner.addGoal({ ...(op.row as unknown as Goal), id: op.id })
        await inner.addCategory({ ...(op.row as unknown as Category), id: op.id }); return
      case 'update':
        if (op.table === 'transactions') return inner.updateTransaction(op.id, op.patch)
        if (op.table === 'recurring') return inner.updateRecurring(op.id, op.patch)
        if (op.table === 'accounts') return inner.updateAccount(op.id, op.patch)
        if (op.table === 'goals') return inner.updateGoal(op.id, op.patch)
        return inner.updateCategory(op.id, op.patch)
      case 'delete':
        if (op.table === 'transactions') return inner.deleteTransaction(op.id)
        if (op.table === 'recurring') return inner.deleteRecurring(op.id)
        if (op.table === 'goals') return inner.deleteGoal(op.id)
        throw new Error('unsupported')
      case 'budget': return inner.setBudget(op.budget)
      case 'rule': return inner.addRule(op.rule)
      case 'ruleDelete': return inner.deleteRule(op.pattern)
      case 'lang': return inner.setLanguage(op.lang)
    }
  }

  /** Keep the phone copy in step once a change is on the server, so it still shows if the connection drops before the next reload. */
  async function applyToCache(q: Queued) {
    const key = q.op.kind === 'budget' ? 'budgets' : q.op.kind === 'rule' || q.op.kind === 'ruleDelete' ? 'rules' : q.op.kind === 'lang' ? null : q.op.table
    if (!key) return
    const cached = await kv.get<unknown>(k('c:' + key))
    if (cached != null) await kv.set(k('c:' + key), overlay(key, cached, [q]))
  }

  async function flushOnce() {
    await ready
    if (!queue.length || !browserOnline()) return
    syncing = true; emit()
    try {
      if (o.beforeSync) await o.beforeSync().catch(() => {})
      while (queue.length) {
        const q = queue[0]
        try {
          await run(q.op)
          netDown = false
          await applyToCache(q)
        } catch (e) {
          if (isRetryable(e)) { netDown = isNetworkError(e); break }
          // The server refused this change: drop it so the rest can go, and tell the user.
          failed = [...failed, { at: q.at, message: (e as Error).message }]
          failedById.set(q.qid, e as Error)
        }
        queue = queue.slice(1)
        await saveQueue()
        emit()
      }
    } finally {
      syncing = false; emit()
    }
  }
  let chain: Promise<void> = Promise.resolve()
  const flush = () => (chain = chain.then(flushOnce, flushOnce))

  /** Queue a change, then try to send it now. Throws only when the server refused it (e.g. a missing migration). */
  async function write(op: Op) {
    await ready
    const q: Queued = { qid: newId(), at: new Date().toISOString(), op }
    queue = [...queue, q]
    await saveQueue()
    emit()
    // Weak signal: the change is safe in the queue, so don't keep the person waiting on "Saving".
    // If the server refuses it later, the strip on top says so.
    if (await within(flush(), writeWait) === SLOW) return
    const err = failedById.get(q.qid)
    if (err) {
      failedById.delete(q.qid)
      failed = failed.filter((f) => f.at !== q.at || f.message !== err.message)
      emit()
      throw err
    }
  }

  /** Read from the server and keep a copy; with no connection use the copy. Queued changes are shown on top. */
  async function read<T>(key: string, f: () => Promise<T>): Promise<T> {
    await ready
    if (browserOnline()) {
      try {
        const asked = f()
        const got = await within(asked, readWait)
        if (got === SLOW) {
          const copy = await kv.get<T>(k('c:' + key))
          if (copy !== undefined) {
            asked.catch(() => {})
            if (!netDown) { netDown = true; emit() }
            return overlay(key, copy, queue)
          }
        }
        const v = got === SLOW ? await asked : got
        await kv.set(k('c:' + key), v)
        if (netDown) { netDown = false; emit() }
        if (key === 'transactions') { lastSync = new Date().toISOString(); await kv.set(k('lastSync'), lastSync) }
        return overlay(key, v, queue)
      } catch (e) {
        if (!isRetryable(e)) throw e
        if (!netDown && isNetworkError(e)) { netDown = true; emit() }
      }
    }
    const cached = await kv.get<T>(k('c:' + key))
    if (cached === undefined) throw new Error(offlineMsg())
    return overlay(key, cached, queue)
  }

  /** Only works with a connection (uploads, AI reading, invites). */
  const needsNet = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    if (!browserOnline()) throw new Error(offlineMsg())
    try { return await f(...a) } catch (e) { if (isNetworkError(e)) throw new Error(offlineMsg()); throw e }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { netDown = false; emit(); void flush() })
    window.addEventListener('offline', () => emit())
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && queue.length) void flush() })
    setInterval(() => {
      if (!browserOnline()) return
      if (queue.length) void flush()
      // after a lost connection, look whether the server answers again (the app reloads its data then)
      else if (netDown && document.visibilityState === 'visible') inner.me().then(() => { if (netDown) { netDown = false; emit() } }).catch(() => {})
    }, 30000)
    void ready.then(() => { if (queue.length) void flush() })
  }

  const sync: SyncApi = {
    status,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    syncNow: () => { netDown = false; return flush() },
    clearFailed: () => { failed = []; emit() },
  }

  return {
    mode: inner.mode,
    sync,
    push: inner.push,
    household: () => read('household', inner.household),
    members: () => read('members', inner.members),
    me: () => read('me', inner.me),
    accounts: () => read('accounts', inner.accounts),
    categories: () => read('categories', inner.categories),
    budgets: () => read('budgets', inner.budgets),
    transactions: () => read('transactions', inner.transactions),
    rules: () => read('rules', inner.rules),
    recurring: () => read('recurring', inner.recurring),
    joinRequests: () => read('joinRequests', inner.joinRequests),
    receipts: () => read('receipts', inner.receipts),
    goals: () => read('goals', inner.goals),

    addTransaction: async (t) => { const id = t.id ?? newId(); await write({ kind: 'add', table: 'transactions', id, row: { ...t, id } }) },
    updateTransaction: (id, p) => write({ kind: 'update', table: 'transactions', id, patch: p }),
    deleteTransaction: (id) => write({ kind: 'delete', table: 'transactions', id }),
    addRecurring: async (r) => { const id = r.id ?? newId(); await write({ kind: 'add', table: 'recurring', id, row: { ...r, id } }) },
    updateRecurring: (id, p) => write({ kind: 'update', table: 'recurring', id, patch: p }),
    deleteRecurring: (id) => write({ kind: 'delete', table: 'recurring', id }),
    addAccount: async (a) => { const id = a.id ?? newId(); await write({ kind: 'add', table: 'accounts', id, row: { archived: false, ...a, id } }) },
    updateAccount: (id, p) => write({ kind: 'update', table: 'accounts', id, patch: p }),
    addCategory: async (c) => { const id = c.id ?? newId(); await write({ kind: 'add', table: 'categories', id, row: { image_url: null, ...c, id } }); return id },
    updateCategory: (id, p) => write({ kind: 'update', table: 'categories', id, patch: p }),
    setBudget: (b) => write({ kind: 'budget', budget: { category_id: b.category_id, month: b.month, amount: b.amount } }),
    addRule: (r) => write({ kind: 'rule', rule: r }),
    deleteRule: (pattern) => write({ kind: 'ruleDelete', pattern }),
    addGoal: async (g) => { const id = g.id ?? newId(); await write({ kind: 'add', table: 'goals', id, row: { ...g, id } }) },
    updateGoal: (id, p) => write({ kind: 'update', table: 'goals', id, patch: p }),
    deleteGoal: (id) => write({ kind: 'delete', table: 'goals', id }),
    setLanguage: (lang) => write({ kind: 'lang', lang }),

    deleteAccount: needsNet(inner.deleteAccount),
    uploadCategoryImage: needsNet(inner.uploadCategoryImage),
    invites: needsNet(inner.invites),
    createInvite: needsNet(inner.createInvite),
    revokeInvite: needsNet(inner.revokeInvite),
    decideJoin: needsNet(inner.decideJoin),
    removeMember: needsNet(inner.removeMember),
    requestJoin: needsNet(inner.requestJoin),
    myJoinRequest: needsNet(inner.myJoinRequest),
    uploadReceiptFile: needsNet(inner.uploadReceiptFile),
    receiptFileUrl: needsNet(inner.receiptFileUrl),
    addReceipt: needsNet(inner.addReceipt),
    updateReceipt: needsNet(inner.updateReceipt),
    deleteReceipt: needsNet(inner.deleteReceipt),
    addTransactionReturningId: needsNet(inner.addTransactionReturningId),
    scanReceipt: needsNet(inner.scanReceipt),
  }
}
