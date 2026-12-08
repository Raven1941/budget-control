import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DataStore, Rule } from './store'
import type { Account, Budget, Category, Household, JoinRequest, Member, Recurring, Transaction } from './types'
import { summarizeMonth, type MonthSummary } from './budget'
import { monthStart } from './money'
import { todayISO } from './demoStore'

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
  joinRequests: JoinRequest[]
  month: string
  setMonth: (m: string) => void
  summary: MonthSummary | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}
const Ctx = createContext<State | null>(null)

export function DataProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  const [s, setS] = useState({
    household: null as Household | null, me: null as Member | null, members: [] as Member[], accounts: [] as Account[],
    categories: [] as Category[], budgets: [] as Budget[], transactions: [] as Transaction[], rules: [] as Rule[],
    recurring: [] as Recurring[], recurringReady: true, joinRequests: [] as JoinRequest[],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [month, setMonth] = useState(monthStart(todayISO()))

  const refresh = useCallback(async () => {
    try {
      const [household, me, members, accounts, categories, budgets, transactions, rules, rec] = await Promise.all([
        store.household(), store.me(), store.members(), store.accounts(), store.categories(), store.budgets(), store.transactions(), store.rules(),
        store.recurring().catch(() => null),
      ])
      const joinRequests = me?.role === 'owner' ? (await store.joinRequests().catch(() => null)) ?? [] : []
      setS({ household, me, members, accounts, categories, budgets, transactions, rules, recurring: rec ?? [], recurringReady: rec !== null, joinRequests })
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [store])

  useEffect(() => { void refresh() }, [refresh])

  // Owner: look for new join requests every 20 s and when the app comes back to the screen.
  const isOwner = s.me?.role === 'owner'
  useEffect(() => {
    if (!isOwner) return
    const check = () => { if (document.visibilityState === 'visible') store.joinRequests().then((r) => { if (r) setS((x) => ({ ...x, joinRequests: r })) }).catch(() => {}) }
    const id = setInterval(check, 20000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [isOwner, store])

  const summary = useMemo(() => (loading ? null : summarizeMonth({ month, today: todayISO(), ...s })), [loading, month, s])

  return <Ctx.Provider value={{ store, ...s, month, setMonth, summary, loading, error, refresh }}>{children}</Ctx.Provider>
}

export function useData() {
  const c = useContext(Ctx)
  if (!c) throw new Error('DataProvider missing')
  return c
}
