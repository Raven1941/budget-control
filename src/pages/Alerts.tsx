import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { todayISO } from '../lib/demoStore'
import { alertText } from '../lib/alertText'
import { useAlerts, usePrefs } from '../lib/useAlerts'
import { askPermission, isIOS, isStandalone, permission, pushOn, setPushOn, subscribePush, unsubscribePush, type Permission } from '../lib/notify'
import type { AlertKind, NotifyPrefs } from '../lib/alerts'
import { Card, Icon, ICONS } from '../components/ui'

const KIND_ICON: Record<AlertKind, string> = { bill: ICONS.calendar, budget_warn: ICONS.pie, budget_over: ICONS.pie, large: ICONS.wallet }

/** The bell: what needs attention today, and which phone notifications to get. */
export default function Alerts() {
  const alerts = useAlerts()
  const { categories, store, goalsReady } = useData()
  const { t, lang } = useI18n()
  const [prefs, setPrefs] = usePrefs()
  const [perm, setPerm] = useState<Permission>(permission())
  const [push, setPush] = useState(pushOn())
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const today = todayISO()
  const needsHome = isIOS() && !isStandalone()

  const errMsg = (e: unknown) => {
    const m = (e as Error).message
    return m === 'needs_migration_9' ? t('needsMigration9') : m === 'not_deployed' ? t('pushLocalOnly') : t('error', { e: m })
  }
  /** Turn on: allow notifications, then register this phone for push on the server (when it is set up). */
  async function enable() {
    setBusy(true); setMsg(null)
    const p = await askPermission()
    setPerm(p)
    if (p === 'granted' && store.push) {
      try {
        const key = await store.push.publicKey()
        const sub = await subscribePush(key)
        if (sub) { await store.push.save(sub, prefs, lang); setPushOn(true); setPush(true) }
      } catch (e) { setMsg(errMsg(e)) }
    }
    setBusy(false)
  }
  async function disable() {
    setBusy(true); setMsg(null)
    try { const ep = await unsubscribePush(); if (ep && store.push) await store.push.remove(ep) } catch (e) { setMsg(errMsg(e)) }
    setPushOn(false); setPush(false); setBusy(false)
  }
  async function test() {
    if (!store.push) return
    setBusy(true); setMsg(null)
    try { const r = await store.push.test(); setMsg(t('testSent', { n: r.sent })) } catch (e) { setMsg(errMsg(e)) }
    setBusy(false)
  }
  const change = (p: Partial<NotifyPrefs>) => {
    const next = { ...prefs, ...p }
    setPrefs(next)
    if (push && store.push) store.push.savePrefs(next, lang).catch(() => {})
  }

  return (
    <div className="page">
      <header className="page-head"><h1>{t('alerts')}</h1></header>

      <Card className="list-card">
        {alerts.length === 0 && <div className="empty"><div className="big">✅</div>{t('noAlerts')}</div>}
        {alerts.map((a) => {
          const { title, body } = alertText(a, today, t, lang, catById)
          return (
            <Link key={a.key} to={a.url} className="alert-row">
              <span className={`alert-ico ${a.kind}`}><Icon d={KIND_ICON[a.kind]} size={18} /></span>
              <div className="grow"><div className="strong">{title}</div><div className="muted small">{body}</div></div>
              <span className="muted"><Icon d={ICONS.chev} size={18} /></span>
            </Link>
          )
        })}
      </Card>

      <div className="section-title"><h2>{t('phoneNotif')}</h2></div>
      <Card>
        {perm === 'unsupported' ? <p className="muted small" style={{ margin: 0 }}>{needsHome ? t('iosHint') : t('notifUnsupported')}</p>
          : perm === 'denied' ? <p className="muted small" style={{ margin: 0 }}>{t('notifBlocked')}</p>
          : perm === 'granted' ? (
            <div className="form">
              <div className="row-between"><span className="strong text-ok">✓ {t('notifOn')}</span>
                {push && <button type="button" className="btn sm" disabled={busy} onClick={() => void test()}>{t('sendTest')}</button>}</div>
              <p className="muted small" style={{ margin: 0 }}>{push ? t('pushOk') : t('pushLocalOnly')}</p>
              {!push && store.push && goalsReady && <button type="button" className="btn" disabled={busy} onClick={() => void enable()}>{t('enableNotif')}</button>}
              {push && <button type="button" className="btn sm" disabled={busy} onClick={() => void disable()}>{t('turnOff')}</button>}
            </div>
          ) : (
            <div className="form">
              {needsHome && <p className="muted small" style={{ margin: 0 }}>{t('iosHint')}</p>}
              <button type="button" className="btn primary" disabled={busy} onClick={() => void enable()}><Icon d={ICONS.bell} size={18} />{t('enableNotif')}</button>
            </div>
          )}
        {msg && <p className="muted small" role="status">{msg}</p>}
      </Card>

      <div className="section-title"><h2>{t('notifySettings')}</h2></div>
      <Card>
        <label className="switch-row"><span className="grow">{t('n_bills')}</span><input type="checkbox" checked={prefs.bills} onChange={(e) => change({ bills: e.target.checked })} /></label>
        {prefs.bills && (
          <div className="switch-row"><span className="grow muted">{t('n_billDays')}</span>
            <div className="segmented" style={{ minWidth: 180 }}>
              {[0, 1, 2, 3, 7].map((d) => <button key={d} type="button" className={prefs.billDays === d ? 'on' : ''} onClick={() => change({ billDays: d })}>{d}</button>)}
            </div>
          </div>
        )}
        <label className="switch-row"><span className="grow">{t('n_budgets')}</span><input type="checkbox" checked={prefs.budgets} onChange={(e) => change({ budgets: e.target.checked })} /></label>
        <label className="switch-row"><span className="grow">{t('n_large')}</span>
          <input className="budget-input num" inputMode="decimal" aria-label={t('n_large')} value={prefs.largeAmount} disabled={!prefs.large}
            onChange={(e) => change({ largeAmount: Number(e.target.value.replace(',', '.')) || 0 })} />
          <input type="checkbox" checked={prefs.large} onChange={(e) => change({ large: e.target.checked })} aria-label={t('n_large')} />
        </label>
      </Card>
    </div>
  )
}
