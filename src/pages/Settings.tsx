import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { resetDemo } from '../lib/demoStore'
import { supabase, supabaseHost } from '../lib/supabaseStore'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui'

export default function Settings() {
  const { store, members, household } = useData()
  const { t, lang, setLang } = useI18n()
  const change = async (l: 'en' | 'ru') => { setLang(l); try { await store.setLanguage(l) } catch { /* offline is fine */ } }
  return (
    <div className="page">
      <header className="page-head"><h1>{t('settings')}</h1></header>
      {store.mode === 'demo' && <p className="note">{t('demoMode')}</p>}
      <Link to="/budgets" className="btn">{t('budgets')} →</Link>
      <Card>
        <h2>{t('language')}</h2>
        <div className="segmented">
          <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => change('en')}>English</button>
          <button type="button" className={lang === 'ru' ? 'on' : ''} onClick={() => change('ru')}>Русский</button>
        </div>
      </Card>
      <Card>
        <h2>{t('members')}</h2>
        <div className="muted small">{household?.name}</div>
        {members.map((m) => <div key={m.user_id} className="tx-row"><span className="grow strong">{m.display_name}</span><span className="muted small">{m.role}</span></div>)}
      </Card>
      <p className="muted small">{store.mode === 'demo' ? 'Data: demo (this browser only)' : `Data: Supabase · ${supabaseHost}`}</p>
      {store.mode === 'demo'
        ? <button type="button" className="btn" onClick={() => { resetDemo(); location.reload() }}>{t('resetDemo')}</button>
        : <button type="button" className="btn" onClick={() => supabase?.auth.signOut().then(() => location.reload())}>{t('signOut')}</button>}
    </div>
  )
}
