import { useEffect, useMemo, useState } from 'react'
import { HashRouter, NavLink, Route, Routes, Link, useLocation } from 'react-router-dom'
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
import { Login, Onboarding } from './pages/Login'

function Shell() {
  const { t } = useI18n()
  const { loading, error, refresh } = useData()
  const { pathname } = useLocation()
  const onAdd = pathname === '/add' || pathname === '/scan'
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  if (loading) return <div className="page center"><div className="spinner" aria-label="Loading" /></div>
  if (error === 'NO_HOUSEHOLD') return <Onboarding onDone={() => void refresh()} />
  const items: [string, string, string][] = [['/', t('nav_home'), ICONS.home], ['/activity', t('nav_activity'), ICONS.list], ['/budgets', t('nav_budgets'), ICONS.pie], ['/credit', t('nav_credit'), ICONS.card], ['/settings', t('nav_more'), ICONS.more], ['/bills', t('nav_bills'), ICONS.calendar], ['/receipts', t('receipts'), ICONS.receipt]]
  return (
    <div className="shell">
      <nav className="sidenav" aria-label="Main">
        <div className="brand"><img src="/favicon.svg" alt="" width={36} height={36} style={{ borderRadius: 11 }} />{t('appName')}</div>
        {[items[0], items[1], items[5], items[6], items[2], items[3], items[4]].map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}><Icon d={d} />{label}</NavLink>)}
        <Link to="/add" className="btn primary">+ {t('newTransaction')}</Link>
      </nav>
      <main className="content">
        {error && <p className="error" role="alert">{t('error', { e: error })}</p>}
        <Routes>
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
        </Routes>
      </main>
      {!onAdd && <nav className="tabbar" aria-label="Menu">
        {items.slice(0, 2).map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}><Icon d={d} />{label}</NavLink>)}
        <Link to="/add" className="fab" aria-label={t('newTransaction')}><Icon d={ICONS.plus} size={26} /></Link>
        {items.slice(3, 5).map(([to, label, d]) => <NavLink key={to} to={to}><Icon d={d} />{label}</NavLink>)}
      </nav>}
    </div>
  )
}

function Root() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const sbStore = useMemo(() => (supabase ? makeSupabaseStore(supabase) : null), [session?.user.id])
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!supabase) return <DataProvider store={demoStore}><Shell /></DataProvider>
  if (session === undefined) return <div className="page center"><div className="spinner" aria-label="Loading" /></div>
  if (!session) return <Login />
  return <DataProvider store={sbStore!}><Shell /></DataProvider>
}

export default function App() {
  return (
    <I18nProvider>
      <HashRouter><Root /></HashRouter>
    </I18nProvider>
  )
}
