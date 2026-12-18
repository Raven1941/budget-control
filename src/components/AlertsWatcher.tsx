import { useEffect, useMemo } from 'react'
import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { todayISO } from '../lib/demoStore'
import { markSeen, unseen } from '../lib/alerts'
import { alertText } from '../lib/alertText'
import { useAlerts } from '../lib/useAlerts'
import { loadSeen, permission, pushOn, saveSeen, showLocal } from '../lib/notify'

/** While the app is open: show each new alert once as a phone notification (unless the server already sends push). */
export function AlertsWatcher() {
  const alerts = useAlerts()
  const { categories } = useData()
  const { t, lang } = useI18n()
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  useEffect(() => {
    if (!alerts.length || permission() !== 'granted') return
    const today = todayISO()
    const fresh = unseen(alerts, loadSeen())
    if (!fresh.length) return
    saveSeen(markSeen(loadSeen(), fresh, today))
    if (pushOn()) return // the server sends these
    for (const a of fresh.slice(0, 3)) {
      const { title, body } = alertText(a, today, t, lang, catById)
      void showLocal(title, body, a.key, a.url)
    }
  }, [alerts, t, lang, catById])
  return null
}
