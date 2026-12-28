import { useState } from 'react'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { addMonths, fmtMoney } from '../lib/money'
import { Bar, BudgetHint, Card, CatIcon } from '../components/ui'
import { parseAmount } from '../lib/split'
import { budgetTone } from '../lib/budget'
import { MonthPicker } from '../components/MonthPicker'

export default function Budgets() {
  const { categories, budgets, month, store, refresh, summary, me } = useData()
  const { t, lang } = useI18n()
  const [draft, setDraft] = useState<Record<string, string>>({})
  const canEdit = me?.role !== 'viewer'
  const limit = (id: string) => budgets.find((b) => b.category_id === id && b.month === month)?.amount
  const spent = (id: string) => summary?.categories.find((l) => l.category.id === id)?.spent ?? 0

  async function saveOne(id: string) {
    const v = draft[id]
    if (v == null) return
    const amount = parseAmount(v)
    // letters or other junk: go back to the saved limit instead of writing 0
    if (!v.trim() || amount > 0 || /^[0.,\s]+$/.test(v)) {
      await store.setBudget({ category_id: id, month, amount: Math.max(0, amount) })
      await refresh()
    }
    setDraft((d) => { const rest = { ...d }; delete rest[id]; return rest })
  }
  async function copyLast() {
    const prev = addMonths(month, -1)
    for (const b of budgets.filter((x) => x.month === prev)) await store.setBudget({ category_id: b.category_id, month, amount: b.amount })
    await refresh()
  }

  return (
    <div className="page">
      <header className="page-head"><MonthPicker /></header>
      {summary && (
        <div className="hero">
          <div className="muted-inv small">{t('monthlyLimit')}</div>
          <div className="hero-num md">{fmtMoney(summary.spent, lang)} <span className="muted-inv" style={{ fontSize: 16, fontWeight: 600 }}>/ {fmtMoney(summary.totalBudget, lang)}</span></div>
          <Bar pct={summary.totalBudget ? (summary.spent / summary.totalBudget) * 100 : 0} tone={budgetTone(summary.spent, summary.totalBudget)} />
        </div>
      )}
      {canEdit && <button type="button" className="btn" onClick={copyLast}>{t('copyLastMonth')}</button>}
      <Card>
        <h2>{t('budgets')}</h2>
        {categories.filter((c) => c.kind !== 'income' && !c.archived).map((c) => {
          const l = limit(c.id) ?? 0, s = spent(c.id), pct = l > 0 ? (s / l) * 100 : 0
          return (
            <div key={c.id} className="cat-line">
              <div className="cat-head">
                <CatIcon category={c} size="sm" />
                <div className="grow">
                  <div className="row-between"><span className="strong ellipsis">{catName(c, lang)}</span><span className={`small ${budgetTone(s, l) === 'over' ? 'text-red strong' : 'muted'}`}>{fmtMoney(s, lang)}</span></div>
                  <Bar pct={pct} tone={budgetTone(s, l)} />
                  <BudgetHint spent={s} limit={l} />
                </div>
                <input className="budget-input" aria-label={`${t('monthlyLimit')} ${catName(c, lang)}`} inputMode="decimal" disabled={!canEdit}
                  value={draft[c.id] ?? (l ? String(l) : '')} placeholder="0" onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })} onBlur={() => saveOne(c.id)} />
              </div>
            </div>
          )
        })}
      </Card>
    </div>
  )
}
