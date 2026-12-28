import { useEffect, useMemo, useState } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, Link, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { I18nProvider, useI18n } from './lib/i18n'
import { DataProvider, useData } from './lib/data'
import { demoStore } from './lib/demoStore'
import { makeSupabaseStore, supabase } from './lib/supabaseStore'
import { Icon, ICONS } from './components/ui'
import Dashboard from './pages/Dashboard'
import Activity from './pages/Activity'
import AddTransaction from './pages/AddTransaction'
import Budgets from './pages/Budgets'
import Credit from './pages/Credit'
import Settings from './pages/Settings'
import Bills from './pages/Bills'
import Scan from './pages/Scan'
import Receipts from './pages/Receipts'
import Categories from './pages/Categories'
import Reports from './pages/Reports'
import Import from './pages/Import'
import Goals from './pages/Goals'
import Rules from './pages/Rules'
import Alerts from './pages/Alerts'
import { AlertsWatcher } from './components/AlertsWatcher'
import { Login, Onboarding } from './pages/Login'
import { makeOfflineStore } from './lib/offline'
import { indexedKV } from './lib/kv'
import { SyncBanner } from './components/SyncBanner'
import { CrashGuard, ErrorToast } from './components/Safety'
import { settleViewport } from './lib/viewportGuard'

function Shell() {
  const { t } = useI18n()
  const { loading, error, refresh } = useData()
  const { pathname } = useLocation()
  const onAdd = pathname === '/add' || pathname === '/scan' || pathname === '/import'
  useEffect(() => { window.scrollTo(0, 0); settleViewport() }, [pathname])
  if (loading) return <div className="page center"><div className="spinner" aria-label="Loading" /></div>
  if (error === 'NO_HOUSEHOLD') return <Onboarding onDone={() => void refresh()} />
  const items: [string, string, string][] = [['/', t('nav_home'), ICONS.home], ['/activity', t('nav_activity'), ICONS.list], ['/budgets', t('nav_budgets'), ICONS.pie], ['/credit', t('nav_credit'), ICONS.card], ['/settings', t('nav_more'), ICONS.more], ['/bills', t('nav_bills'), ICONS.calendar], ['/receipts', t('receipts'), ICONS.receipt], ['/reports', t('reports'), ICONS.chart], ['/goals', t('nav_goals'), ICONS.target]]
  return (
    <div className="shell">
      <nav className="sidenav" aria-label="Main">
        <div className="brand"><img src="/favicon.svg" alt="" width={36} height={36} style={{ borderRadius: 11 }} />{t('appName')}</div>
        {[items[0], items[1], items[5], items[6], items[2], items[8], items[7], items[3], items[4]].map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}><Icon d={d} />{label}</NavLink>)}
        <Link to="/add" className="btn primary">+ {t('newTransaction')}</Link>
      </nav>
      <main className="content">
        <SyncBanner />
        <AlertsWatcher />
        {error && <p className="error" role="alert">{t('error', { e: error })}</p>}
        <CrashGuard key={pathname}><Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/add" element={<AddTransaction />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/credit" element={<Credit />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/receipts" element={<Receipts />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/import" element={<Import />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></CrashGuard>
        <ErrorToast />
      </main>
      {!onAdd && <nav className="tabbar" aria-label="Menu">
        {items.slice(0, 2).map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}><Icon d={d} />{label}</NavLink>)}
        <Link to="/add" className="fab" aria-label={t('newTransaction')}><Icon d={ICONS.plus} size={26} /></Link>
        {items.slice(3, 5).map(([to, label, d]) => <NavLink key={to} to={to}><Icon d={d} />{label}</NavLink>)}
      </nav>}
    </div>
  )
}

/** The sign-in Supabase keeps in this browser (used only when offline). */
function savedSession(): Session | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const s = JSON.parse(localStorage.getItem(k) ?? 'null') as Session | null
        if (s?.user?.id) return s
      }
    }
  } catch { /* ignore */ }
  return null
}

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const userId = session?.user.id
  const sbStore = useMemo(() => (supabase && userId
    ? makeOfflineStore(makeSupabaseStore(supabase), { kv: indexedKV(), userId, beforeSync: () => supabase!.auth.getSession() })
    : null), [userId])
  useEffect(() => {
    if (!supabase) return
    // Offline with an expired sign-in token, Supabase reports no session. Keep the saved one so the app opens
    // with the data on this phone; the token is refreshed by itself once the phone is online again.
    const keep = (s: Session | null) => s ?? (navigator.onLine ? null : savedSession())
    supabase.auth.getSession().then(({ data }) => setSession(keep(data.session))).catch(() => setSession(savedSession()))
    const { data } = supabase.auth.onAuthStateChange((e, s) => setSession(e === 'SIGNED_OUT' ? null : keep(s)))
    const back = () => { void supabase!.auth.getSession().then(({ data: d }) => { if (d.session) setSession(d.session) }) }
    window.addEventListener('online', back)
    return () => { data.subscription.unsubscribe(); window.removeEventListener('online', back) }
  }, [])
  if (!supabase) return <DataProvider store={demoStore}><Shell /></DataProvider>
  if (session === undefined) return <div className="page center"><div className="spinner" aria-label="Loading" /></div>
  if (!session) return <Login />
  return <DataProvider store={sbStore!}><Shell /></DataProvider>
}

export default function App() {
  return (
    <I18nProvider>
      <CrashGuard><HashRouter><Root /></HashRouter></CrashGuard>
    </I18nProvider>
  )
}
