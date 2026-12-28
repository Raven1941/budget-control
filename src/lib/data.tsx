import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { DataStore, Rule } from './store'
import type { Account, Budget, Category, Goal, Household, JoinRequest, Member, Recurring, Transaction } from './types'
import { summarizeMonth, type MonthSummary } from './budget'
import { monthStart } from './money'
import { todayISO } from './demoStore'
import type { SyncStatus } from './offline'

interface State {
  store: DataStore
  household: Household | null
  me: Member | null
  members: Member[]
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
  transactions: Transaction[]
  rules: Rule[]
  recurring: Recurring[]
  recurringReady: boolean
  goals: Goal[]
  /** false until migration 0009 is run */
  goalsReady: boolean
  joinRequests: JoinRequest[]
  month: string
  setMonth: (m: string) => void
  /** The month picked on Home. */
  summary: MonthSummary | null
  /** The real current month, whatever month is picked: for bills and credit due now. */
  current: MonthSummary | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  /** Offline / sync state; null in demo mode. */
  sync: SyncStatus | null
}
const Ctx = createContext<State | null>(null)

export function DataProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  const [s, setS] = useState({
    household: null as Household | null, me: null as Member | null, members: [] as Member[], accounts: [] as Account[],
    categories: [] as Category[], budgets: [] as Budget[], transactions: [] as Transaction[], rules: [] as Rule[],
    recurring: [] as Recurring[], recurringReady: true, goals: [] as Goal[], goalsReady: true, joinRequests: [] as JoinRequest[],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [month, setMonth] = useState(monthStart(todayISO()))

  // Two reloads can overlap; an older answer must not replace a newer one.
  const turn = useRef(0)
  const loadedAt = useRef(0)
  const refresh = useCallback(async () => {
    const mine = ++turn.current
    try {
      const [household, me, members, accounts, categories, budgets, transactions, rules, rec, goals] = await Promise.all([
        store.household(), store.me(), store.members(), store.accounts(), store.categories(), store.budgets(), store.transactions(), store.rules(),
        store.recurring().catch(() => null), store.goals().catch(() => null),
      ])
      const joinRequests = me?.role === 'owner' ? (await store.joinRequests().catch(() => null)) ?? [] : []
      if (mine !== turn.current) return
      loadedAt.current = Date.now()
      setS({ household, me, members, accounts, categories, budgets, transactions, rules, recurring: rec ?? [], recurringReady: rec !== null, goals: goals ?? [], goalsReady: goals !== null, joinRequests })
      setError(null)
    } catch (e) {
      if (mine === turn.current) setError((e as Error).message)
    } finally {
      if (mine === turn.current) setLoading(false)
    }
  }, [store])

  useEffect(() => { void refresh() }, [refresh])

  // The app stays open in the background for days. Back on the screen: load what the family added meanwhile,
  // and move on to the new month if it has changed.
  const [today, setToday] = useState(todayISO())
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible') return
      const now = todayISO()
      if (now !== today) {
        setToday(now)
        setMonth((m) => (m === monthStart(today) ? monthStart(now) : m))
      }
      if (now !== today || Date.now() - loadedAt.current > 60_000) void refresh()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [today, refresh])

  // Owner: look for new join requests every 20 s and when the app comes back to the screen.
  const isOwner = s.me?.role === 'owner'
  useEffect(() => {
    if (!isOwner) return
    const check = () => { if (document.visibilityState === 'visible') store.joinRequests().then((r) => { if (r) setS((x) => ({ ...x, joinRequests: r })) }).catch(() => {}) }
    const id = setInterval(check, 20000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [isOwner, store])

  // Offline layer: show its state, and reload once queued changes are sent or the connection is back.
  const [sync, setSync] = useState<SyncStatus | null>(() => store.sync?.status() ?? null)
  const prev = useRef(sync)
  const backlog = useRef(false)
  useEffect(() => {
    if (!store.sync) return
    return store.sync.subscribe((n) => {
      const p = prev.current
      prev.current = n
      setSync(n)
      if (n.pending > 0 && !n.online) backlog.current = true
      if (p && !p.online && n.online) void refresh()
      else if (backlog.current && n.pending === 0 && !n.syncing) { backlog.current = false; void refresh() }
    })
  }, [store, refresh])

  const summary = useMemo(() => (loading ? null : summarizeMonth({ month, today, ...s })), [loading, month, today, s])
  const current = useMemo(() => (loading ? null : summarizeMonth({ month: monthStart(today), today, ...s })), [loading, today, s])

  return <Ctx.Provider value={{ store, ...s, month, setMonth, summary, current, loading, error, refresh, sync }}>{children}</Ctx.Provider>
}

export function useData() {
  const c = useContext(Ctx)
  if (!c) throw new Error('DataProvider missing')
  return c
}
