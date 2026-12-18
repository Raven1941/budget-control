import { useMemo, useState, type FormEvent } from 'react'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { merchantKey, ruleUses } from '../lib/learn'
import { Card, CatIcon, Field, Icon, ICONS } from '../components/ui'

/** Learned categories: "Sobeys -> Groceries". Change the category, forget one, or add one by hand. */
export default function Rules() {
  const { rules, categories, transactions, store, refresh, me } = useData()
  const { t, lang } = useI18n()
  const canEdit = me?.role !== 'viewer'
  const [err, setErr] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [cat, setCat] = useState('')
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const uses = useMemo(() => ruleUses(rules, transactions), [rules, transactions])
  const cats = categories.filter((c) => !c.archived && c.kind !== 'income')
  const sorted = [...rules].sort((a, b) => (uses.get(b.pattern) ?? 0) - (uses.get(a.pattern) ?? 0) || a.pattern.localeCompare(b.pattern))

  const run = async (f: () => Promise<void>) => { try { setErr(null); await f(); await refresh() } catch (e) { setErr(t('error', { e: (e as Error).message })) } }
  const add = (e: FormEvent) => {
    e.preventDefault()
    const pattern = merchantKey(name)
    if (!pattern || !cat) return setErr(t('required'))
    void run(async () => { await store.addRule({ pattern, category_id: cat }); setName(''); setCat('') })
  }

  return (
    <div className="page">
      <header className="page-head"><h1>{t('learnedCats')}</h1></header>
      <p className="muted small" style={{ margin: '0 2px' }}>{t('learnedHint')}</p>
      {err && <p className="error" role="alert">{err}</p>}
      <Card className="list-card">
        {sorted.length === 0 && <div className="empty"><div className="big">🧠</div>{t('noRules')}</div>}
        {sorted.map((r) => {
          const c = catById.get(r.category_id)
          return (
            <div key={r.pattern} className="tx-row rule-row">
              <CatIcon category={c} size="sm" />
              <div className="grow">
                <div className="strong ellipsis" style={{ textTransform: 'capitalize' }}>{r.pattern}</div>
                <div className="muted small">{t('usedTimes', { n: uses.get(r.pattern) ?? 0 })}</div>
              </div>
              {canEdit ? (
                <>
                  <select aria-label={t('category')} value={r.category_id} onChange={(e) => void run(() => store.addRule({ pattern: r.pattern, category_id: e.target.value }))}>
                    {cats.map((x) => <option key={x.id} value={x.id}>{catName(x, lang)}</option>)}
                  </select>
                  <button type="button" className="icon-btn sm-btn" aria-label={`${t('forget')}: ${r.pattern}`} onClick={() => void run(() => store.deleteRule(r.pattern))}><Icon d={ICONS.x} size={16} /></button>
                </>
              ) : <span className="small strong">{catName(c, lang)}</span>}
            </div>
          )
        })}
      </Card>
      {canEdit && (
        <Card>
          <form className="form" onSubmit={add}>
            <h2>{t('addRule')}</h2>
            <div className="grid-2">
              <Field label={t('storeName')}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sobeys" /></Field>
              <Field label={t('category')}>
                <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">—</option>{cats.map((x) => <option key={x.id} value={x.id}>{catName(x, lang)}</option>)}</select>
              </Field>
            </div>
            <button type="submit" className="btn primary">{t('save')}</button>
          </form>
        </Card>
      )}
    </div>
  )
}
