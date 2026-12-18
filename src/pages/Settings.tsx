import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { resetDemo } from '../lib/demoStore'
import { supabase, supabaseHost } from '../lib/supabaseStore'
import { getLook, getTheme, setLook, setTheme, type Look, type Theme } from '../lib/theme'
import { transactionsCsv, downloadText } from '../lib/csv'
import { backupJson } from '../lib/backup'
import { Card, Icon, ICONS } from '../components/ui'
import { FamilySection } from '../components/Family'

export default function Settings() {
  const { store, members, household, transactions, accounts, categories, me, budgets, rules, recurring, goals } = useData()
  const { t, lang, setLang } = useI18n()
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState<string | null>(null)
  const savePw = async () => {
    if (!supabase || pw.length < 8) return setPwMsg(t('passwordMin'))
    const { error } = await supabase.auth.updateUser({ password: pw })
    setPwMsg(error ? error.message : t('passwordSaved')); if (!error) setPw('')
  }
  const change = async (l: 'en' | 'ru') => { setLang(l); try { await store.setLanguage(l) } catch { /* offline is fine */ } }
  const pickTheme = (x: Theme) => { setTheme(x); setThemeState(x) }
  const [look, setLookState] = useState<Look>(getLook())
  const pickLook = (x: Look) => { setLook(x); setLookState(x) }
  const backup = async () => {
    let receipts = null
    try { receipts = await store.receipts() } catch { /* receipts not set up or offline: back up the rest */ }
    downloadText(`family-budget-backup-${new Date().toISOString().slice(0, 10)}.json`,
      backupJson({ household, members, accounts, categories, budgets, transactions, rules, recurring, receipts, goals }), 'application/json')
  }
  const exportAll = () => downloadText(`family-budget-all-${new Date().toISOString().slice(0, 10)}.csv`,
    transactionsCsv([...transactions].sort((a, b) => (a.txn_date < b.txn_date ? -1 : 1)), { accounts, categories, members, lang }))
  const standalone = typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone)

  return (
    <div className="page">
      <header className="page-head"><h1>{t('settings')}</h1></header>
      {store.mode === 'demo' && <p className="note">{t('demoMode')}</p>}

      <Card>
        <div className="row-between">
          <div className="avatar" style={{ width: 48, height: 48, fontSize: 20 }}>{(me?.display_name ?? household?.name ?? '?').charAt(0).toUpperCase()}</div>
          <div className="grow"><div className="strong">{me?.display_name ?? '—'}</div><div className="muted small">{household?.name} · {household?.base_currency ?? 'CAD'}</div></div>
        </div>
      </Card>

      <div className="section-title"><h2>{t('appearance')}</h2></div>
      <Card>
        <div className="segmented" role="radiogroup" aria-label={t('appearance')}>
          {(['auto', 'light', 'dark'] as Theme[]).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={theme === x} className={theme === x ? 'on' : ''} onClick={() => pickTheme(x)}>
              {x === 'auto' ? t('themeAuto') : x === 'light' ? `☀️ ${t('themeLight')}` : `🌙 ${t('themeDark')}`}
            </button>
          ))}
        </div>
        <div className="segmented" role="radiogroup" aria-label={t('lookLabel')} style={{ marginTop: 10 }}>
          {(['glass', 'classic'] as Look[]).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={look === x} className={look === x ? 'on' : ''} onClick={() => pickLook(x)}>
              {x === 'glass' ? t('lookGlass') : t('lookClassic')}
            </button>
          ))}
        </div>
      </Card>

      <div className="section-title"><h2>{t('language')}</h2></div>
      <Card>
        <div className="segmented">
          <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => change('en')}>English</button>
          <button type="button" className={lang === 'ru' ? 'on' : ''} onClick={() => change('ru')}>Русский</button>
        </div>
      </Card>

      <div className="section-title"><h2>{t('general')}</h2></div>
      <Card className="menu-list">
        <Link to="/import" className="menu-item"><Icon d={ICONS.upload} />{t('importBank')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/reports" className="menu-item"><Icon d={ICONS.chart} />{t('reports')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/goals" className="menu-item"><Icon d={ICONS.target} />{t('goals')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/alerts" className="menu-item"><Icon d={ICONS.bell} />{t('alerts')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/budgets" className="menu-item"><Icon d={ICONS.pie} />{t('budgets')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/bills" className="menu-item"><Icon d={ICONS.calendar} />{t('bills')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/categories" className="menu-item"><Icon d={ICONS.grid} />{t('categoriesT')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/rules" className="menu-item"><Icon d={ICONS.sparkle} />{t('learnedCats')}<span className="chev muted small">{rules.length}</span></Link>
        <Link to="/receipts" className="menu-item"><Icon d={ICONS.receipt} />{t('receipts')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <Link to="/credit" className="menu-item"><Icon d={ICONS.card} />{t('creditAndDebts')}<span className="chev"><Icon d={ICONS.chev} size={18} /></span></Link>
        <button type="button" className="menu-item" onClick={exportAll}><Icon d={ICONS.download} />{t('exportCsv')}<span className="chev muted small">{transactions.length}</span></button>
        <button type="button" className="menu-item" onClick={() => void backup()}><Icon d={ICONS.shield} />{t('backupJson')}<span className="chev muted small">JSON</span></button>
      </Card>

      <FamilySection />

      {store.mode === 'supabase' && (<>
        <div className="section-title"><h2>{t('setPassword')}</h2></div>
        <Card>
          <div className="row-between gap">
            <input className="budget-input grow" style={{ width: 'auto' }} type="password" autoComplete="new-password" aria-label={t('password')} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t('passwordMin')} />
            <button type="button" className="btn primary" onClick={savePw}>{t('save')}</button>
          </div>
          {pwMsg && <p className="muted small">{pwMsg}</p>}
        </Card>
      </>)}

      {!standalone && <p className="note">{t('addToHome')}</p>}

      <Card className="menu-list">
        {store.mode === 'demo'
          ? <button type="button" className="menu-item" onClick={() => { resetDemo(); location.reload() }}><Icon d={ICONS.back} />{t('resetDemo')}</button>
          : <button type="button" className="menu-item" style={{ color: 'var(--orange)' }} onClick={() => supabase?.auth.signOut().then(() => location.reload())}><Icon d={ICONS.logout} />{t('signOut')}</button>}
      </Card>
      <p className="muted tiny" style={{ textAlign: 'center' }}>{store.mode === 'demo' ? 'Data: demo (this browser only)' : `Data: Supabase · ${supabaseHost}`}</p>
    </div>
  )
}
