import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName, type TKey } from '../lib/i18n'
import { DEFAULT_FX, fmtMoney } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { addDaysISO, firstOnOrAfter, monthlyEquivalent, nextAfter, upcoming, type UpcomingItem } from '../lib/recurring'
import { parseAmount } from '../lib/split'
import { isCredit } from '../lib/types'
import type { Currency, Direction, Frequency, Recurring } from '../lib/types'
import { Card, CatIcon, Field, Icon, ICONS } from '../components/ui'
import { idFromRef } from '../lib/bankImport'
import { useRelDate } from '../lib/useRelDate'

const FREQS: Frequency[] = ['weekly', 'biweekly', 'monthly', 'quarterly', 'yearly']

export default function Bills() {
  const { recurring, recurringReady, current, categories, accounts, store, refresh, me, household } = useData()
  const { t, lang } = useI18n()
  const rel = useRelDate()
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const open = (r: Recurring | 'new') => { setEditing(r); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const canEdit = me?.role !== 'viewer'
  const today = todayISO()
  const catById = new Map(categories.map((c) => [c.id, c]))
  const accById = new Map(accounts.map((a) => [a.id, a]))
  const items = upcoming(recurring, current?.credit ?? [], today, 30)
  const cadOf = (x: { amount: number; currency: string }) => x.amount * (DEFAULT_FX[x.currency as Currency] ?? 1)
  const due = items.filter((x) => x.direction !== 'income').reduce((s, x) => s + cadOf(x), 0)
  const inc = items.filter((x) => x.direction === 'income').reduce((s, x) => s + cadOf(x), 0)

  async function pay(x: UpcomingItem) {
    const r = x.recurring!
    setBusy(x.key)
    try {
      await store.addTransaction({
        // the same payment always gets the same id: a retry, or both of you tapping Paid, records it once
        id: await idFromRef(household?.id ?? 'local', `recurring:${r.id}:${x.date}`),
        account_id: r.account_id, direction: r.direction, to_account_id: r.direction === 'transfer' ? r.to_account_id : null,
        category_id: r.direction === 'transfer' ? null : r.category_id, member_user_id: me?.user_id ?? null,
        txn_date: x.date <= today ? x.date : today, amount: r.amount, currency: r.currency, fx_rate: DEFAULT_FX[r.currency] ?? 1,
        merchant: r.name, note: null, source: 'manual', status: 'confirmed',
      })
      await store.updateRecurring(r.id, { next_date: nextAfter(r.start_date, r.frequency, x.date) })
      await refresh()
    } finally { setBusy(null) }
  }
  async function skip(x: UpcomingItem) {
    const r = x.recurring!
    setBusy(x.key)
    try { await store.updateRecurring(r.id, { next_date: nextAfter(r.start_date, r.frequency, x.date) }); await refresh() } finally { setBusy(null) }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('bills')}</h1>
        {canEdit && recurringReady && <button type="button" className="icon-btn primary" aria-label={t('addRecurring')} onClick={() => open('new')}><Icon d={ICONS.plus} /></button>}
      </header>
      {!recurringReady && <p className="note">{t('needsMigration')}</p>}

      <div className="hero grid-2">
        <div><div className="muted-inv small">{t('billsDue')}</div><div className="hero-num md">{fmtMoney(due, lang)}</div></div>
        <div><div className="muted-inv small">{t('incomeExpected')}</div><div className="hero-num md">{fmtMoney(inc, lang)}</div></div>
      </div>

      {editing && <RecurringForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}

      <div className="section-title"><h2>{t('upcoming')}</h2><span className="muted small">{t('next30')}</span></div>
      <Card className="list-card">
        {items.length === 0 && <div className="empty"><div className="big">📅</div>{t('noRecurring')}</div>}
        {items.map((x) => {
          const isNext = x.kind === 'recurring' && x.recurring!.next_date === x.date
          return (
            <div key={x.key} className={`tx-row ${x.overdue ? 'is-review' : ''}`}>
              <CatIcon category={x.kind === 'credit' || x.direction === 'transfer' ? null : catById.get(x.categoryId ?? '')} />
              <div className="grow">
                <div className="strong ellipsis">{x.name}</div>
                <div className={`small ${x.overdue ? 'text-over strong' : 'muted'}`}>{rel(x.date)}{x.kind === 'credit' ? ` · ${t('creditPayment')}` : ''}</div>
                {canEdit && isNext && x.date <= addDaysISO(today, 7) && (
                  <div className="row-actions">
                    <button type="button" className="btn primary sm" disabled={busy === x.key} onClick={() => pay(x)}>✓ {t('markPaid')}</button>
                    <button type="button" className="btn sm" disabled={busy === x.key} onClick={() => skip(x)}>{t('skip')}</button>
                  </div>
                )}
                {canEdit && x.kind === 'credit' && (
                  <div className="row-actions"><Link className="btn sm" to={`/add?type=transfer&to=${x.key.slice(7)}&amount=${x.amount}`}>{t('debtPayment')} →</Link></div>
                )}
              </div>
              <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(x.amount, lang, x.currency as Currency)}</div>
            </div>
          )
        })}
      </Card>

      {recurringReady && (
        <>
          <div className="section-title"><h2>{t('recurringList')}</h2><span className="muted small">{recurring.length}</span></div>
          <Card className="list-card">
            {recurring.length === 0 && <div className="empty">{t('noRecurring')}</div>}
            {[...recurring].sort((a, b) => Number(b.active) - Number(a.active) || a.next_date.localeCompare(b.next_date)).map((r) => (
              <div key={r.id} className="tx-row" style={{ opacity: r.active ? 1 : 0.55 }}>
                <CatIcon category={r.direction === 'transfer' ? null : catById.get(r.category_id ?? '')} />
                <div className="grow">
                  <div className="strong ellipsis">{r.name}</div>
                  <div className="muted small">{t(`f_${r.frequency}` as TKey)} · {r.active ? rel(r.next_date) : t('paused')}</div>
                  <div className="muted tiny">{catName(catById.get(r.category_id ?? ''), lang) !== '—' ? catName(catById.get(r.category_id ?? ''), lang) + ' · ' : ''}{accById.get(r.account_id)?.name}</div>
                  {canEdit && (
                    <div className="row-actions">
                      <button type="button" className="link small" onClick={() => open(r)}>{t('edit')}</button>
                      <button type="button" className="link small" onClick={async () => {
                        await store.updateRecurring(r.id, r.active ? { active: false } : { active: true, next_date: firstOnOrAfter(r.start_date, r.frequency, today) }); await refresh()
                      }}>{r.active ? t('pause') : t('resume')}</button>
                      <button type="button" className="link small danger" onClick={async () => { if (!window.confirm(t('confirmDeleteRecurring', { n: r.name }))) return; await store.deleteRecurring(r.id); await refresh() }}>{t('delete')}</button>
                    </div>
                  )}
                </div>
                <div className="col-end">
                  <div className={`amt ${r.direction}`}>{fmtMoney(r.amount, lang, r.currency)}</div>
                  {r.frequency !== 'monthly' && <div className="muted tiny">{t('perMonth', { x: fmtMoney(monthlyEquivalent(r), lang, r.currency) })}</div>}
                </div>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  )
}

function RecurringForm({ initial, onDone }: { initial: Recurring | null; onDone: () => void }) {
  const { accounts, categories, store, refresh } = useData()
  const { t, lang } = useI18n()
  const active = accounts.filter((a) => !a.archived)
  const cashAccts = active.filter((a) => !isCredit(a.kind))
  const creditAccts = active.filter((a) => isCredit(a.kind))
  const [f, setF] = useState({
    name: initial?.name ?? '', direction: (initial?.direction ?? 'expense') as Direction, amount: initial ? String(initial.amount) : '',
    category_id: initial?.category_id ?? '', account_id: initial?.account_id ?? cashAccts[0]?.id ?? active[0]?.id ?? '',
    to_account_id: initial?.to_account_id ?? creditAccts[0]?.id ?? '', frequency: (initial?.frequency ?? 'monthly') as Frequency,
    date: initial?.next_date ?? todayISO(),
  })
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const cats = categories.filter((c) => !c.archived && (f.direction === 'income' ? c.kind === 'income' : c.kind !== 'income'))
  const fromList = f.direction === 'expense' ? active : cashAccts

  const [saving, setSaving] = useState(false)
  const newId = useRef(crypto.randomUUID())
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const amount = parseAmount(f.amount)
    if (!f.name.trim()) return setErr(t('name') + ': ' + t('required'))
    if (!(amount > 0)) return setErr(t('amount') + ': ' + t('required'))
    if (f.direction !== 'transfer' && !f.category_id) return setErr(t('category') + ': ' + t('required'))
    const acc = accounts.find((a) => a.id === f.account_id)
    const keepStart = initial && initial.frequency === f.frequency && initial.next_date === f.date
    const row = {
      name: f.name.trim(), direction: f.direction, amount, account_id: f.account_id,
      to_account_id: f.direction === 'transfer' ? f.to_account_id : null, category_id: f.direction === 'transfer' ? null : f.category_id,
      currency: acc?.currency ?? 'CAD', frequency: f.frequency,
      start_date: keepStart ? initial!.start_date : f.date, next_date: f.date, active: initial?.active ?? true,
    }
    setSaving(true)
    try {
      if (initial) await store.updateRecurring(initial.id, row); else await store.addRecurring({ ...row, id: newId.current })
      await refresh(); onDone()
    } catch (e2) { setErr(t('error', { e: (e2 as Error).message })); setSaving(false) }
  }

  const tabs: [Direction, string][] = [['expense', t('expense')], ['income', t('incomeF')], ['transfer', t('debtPayment')]]
  return (
    <form className="card form" onSubmit={submit}>
      <h2>{initial ? t('edit') : t('addRecurring')}</h2>
      <div className="segmented">
        {tabs.map(([d, label]) => <button key={d} type="button" className={f.direction === d ? 'on' : ''} onClick={() => setF({ ...f, direction: d, category_id: '', account_id: d === 'expense' ? f.account_id : cashAccts[0]?.id ?? f.account_id })}>{label}</button>)}
      </div>
      <Field label={t('name')}><input value={f.name} onChange={set('name')} placeholder={f.direction === 'income' ? 'Payroll' : 'Rent, Bell, Netflix'} /></Field>
      <div className="grid-2">
        <Field label={t('amount')}><input inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="0.00" /></Field>
        <Field label={t('frequency')}><select value={f.frequency} onChange={set('frequency')}>{FREQS.map((x) => <option key={x} value={x}>{t(`f_${x}` as TKey)}</option>)}</select></Field>
        <Field label={t('firstDate')}><input type="date" value={f.date} onChange={set('date')} /></Field>
        {f.direction !== 'transfer' && (
          <Field label={t('category')}><select value={f.category_id} onChange={set('category_id')}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{catName(c, lang)}</option>)}</select></Field>
        )}
      </div>
      <Field label={f.direction === 'expense' ? t('paidWith') : f.direction === 'income' ? t('depositTo') : t('payFrom')}>
        <select value={f.account_id} onChange={set('account_id')}>{fromList.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''}</option>)}</select>
      </Field>
      {f.direction === 'transfer' && (
        <Field label={t('payTo')}><select value={f.to_account_id} onChange={set('to_account_id')}>{creditAccts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row-actions"><button type="submit" className="btn primary" disabled={saving}>{saving ? t('saving') : t('save')}</button><button type="button" className="btn" onClick={onDone}>{t('cancel')}</button></div>
    </form>
  )
}
