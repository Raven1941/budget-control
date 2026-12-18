import { useEffect, useMemo, useState } from 'react'
import { useData } from './data'
import { summarizeMonth } from './budget'
import { monthStart } from './money'
import { todayISO } from './demoStore'
import { computeAlerts, type Alert } from './alerts'
import { loadPrefs, savePrefs } from './notify'
import type { NotifyPrefs } from './alerts'

const EVT = 'notify-prefs-changed'

/** Settings for alerts on this phone; every screen using it updates together. */
export function usePrefs(): [NotifyPrefs, (p: NotifyPrefs) => void] {
  const [prefs, set] = useState(loadPrefs)
  useEffect(() => {
    const f = () => set(loadPrefs())
    window.addEventListener(EVT, f)
    return () => window.removeEventListener(EVT, f)
  }, [])
  return [prefs, (p) => { savePrefs(p); set(p); window.dispatchEvent(new Event(EVT)) }]
}

/** Alerts for today (always the current month, whatever month is picked on Home). */
export function useAlerts(): Alert[] {
  const { loading, accounts, categories, budgets, transactions, recurring, me } = useData()
  const [prefs] = usePrefs()
  const today = todayISO()
  return useMemo(() => {
    if (loading) return []
    const summary = summarizeMonth({ month: monthStart(today), today, accounts, categories, budgets, transactions })
    return computeAlerts({ today, prefs, summary, recurring, transactions, myUserId: me?.user_id })
  }, [loading, today, accounts, categories, budgets, transactions, recurring, me, prefs])
}
