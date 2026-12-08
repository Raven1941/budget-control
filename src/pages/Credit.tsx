import { useState, type FormEvent } from 'react'
import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import type { AccountKind, Currency, NewAccount } from '../lib/types'
import { isCredit } from '../lib/types'
import { Bar, Card, Field, Icon, ICONS } from '../components/ui'

export default function Credit() {
  const { summary, accounts, me } = useData()
  const { t, lang } = useI18n()
  const [adding, setAdding] = useState(false)
  if (!summary) return null
  const m = (n: number, c: Currency = 'CAD') => fmtMoney(n, lang, c)
  const fmtD = (d: string) => new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })
  const cashAccts = accounts.filter((a) => !isCredit(a.kind) && !a.archived)

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('creditAndDebts')}</h1>
        {me?.role !== 'viewer' && <button type="button" className="icon-btn primary" aria-label={t('addAccount')} onClick={() => setAdding(true)}><Icon d={ICONS.plus} /></button>}
      </header>
      {adding && <AddAccount onDone={() => setAdding(false)} />}

      <div className="hero grid-2">
        <div><div className="muted-inv small">{t('totalOwed')}</div><div className="hero-num md">{m(summary.totalOwed)}</div></div>
        <div><div className="muted-inv small">{t('dueThisMonth')}</div><div className="hero-num md">{m(summary.totalDue)}</div></div>
        <div><div className="muted-inv small">{t('interestThisMonth')}</div><div className="hero-mid warn">{m(summary.totalInterest)}</div></div>
        <div><div className="muted-inv small">{t('availableCredit')}</div><div className="hero-mid">{m(summary.totalAvailableCredit)}</div></div>
      </div>

      {summary.credit.map((c) => {
        const a = c.account
        const fin = c.paymentsMade != null && a.installments_total
        const pct = fin ? (c.paymentsMade! / a.installments_total!) * 100 : c.utilisationPct ?? 0
        const label = fin ? t('paymentsMade', { a: c.paymentsMade!, b: a.installments_total! }) : a.credit_limit ? t('usedOfLimit', { p: c.utilisationPct ?? 0, x: m(a.credit_limit, a.currency) }) : ''
        const dueSoon = c.remainingDue > 0 && c.dueDate && c.dueDate >= todayISO()
        return (
          <Card key={a.id}>
            <div className="row-between"><span className="strong">{a.name}</span><span className="strong">{m(c.balance, a.currency)}</span></div>
            <div className="muted small">{t(`k_${a.kind}`)}{a.last4 ? ` ••${a.last4}` : ''}</div>
            <Bar pct={pct} tone={fin ? 'soft' : (c.utilisationPct ?? 0) > 75 ? 'over' : 'ok'} />
            <div className="row-between muted small"><span>{label}</span><span>{a.interest_rate != null ? `${a.interest_rate}%` : ''}</span></div>
            {a.promo_end_date && <div className="muted small">{t('promoEnds', { d: new Date(a.promo_end_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short', year: 'numeric' }) })}</div>}
            <div className={`due-box ${dueSoon ? 'warn' : ''}`}>
              <span>{c.remainingDue > 0 ? (c.dueDate ? t('due', { d: fmtD(c.dueDate) }) : t('nextPayment')) : `${t('paid')} ✓`}</span>
              <span className="strong">{m(c.remainingDue > 0 ? c.remainingDue : c.paidThisMonth, a.currency)}</span>
            </div>
          </Card>
        )
      })}
      <p className="note">{t('creditRule')}</p>
      <Card>
        <h2>{t('accounts')}</h2>
        {cashAccts.map((a) => <div key={a.id} className="tx-row"><span className="grow">{a.name}{a.last4 ? ` ••${a.last4}` : ''}</span><span className="muted small">{t(`k_${a.kind}`)} · {a.currency}</span></div>)}
      </Card>
    </div>
  )
}

function AddAccount({ onDone }: { onDone: () => void }) {
  const { store, refresh, me } = useData()
  const { t } = useI18n()
  const [f, setF] = useState({ name: '', kind: 'credit_card' as AccountKind, last4: '', currency: 'CAD' as Currency, balance: '', limit: '', rate: '', day: '', payment: '', installments: '' })
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const credit = isCredit(f.kind)
  const fin = f.kind === 'financing' || f.kind === 'loan'
  const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return setErr(t('accountName') + ': ' + t('required'))
    const a: NewAccount = {
      name: f.name.trim(), kind: f.kind, institution: 'CIBC', last4: f.last4 || null, currency: f.currency, owner_user_id: me?.user_id ?? null,
      opening_balance: n(f.balance) ?? 0, opening_date: todayISO(), credit_limit: credit ? n(f.limit) : null, interest_rate: credit ? n(f.rate) : null,
      payment_day: credit ? n(f.day) : null, min_payment: credit && !fin ? n(f.payment) : null, installment_amount: fin ? n(f.payment) : null,
      installments_total: fin ? n(f.installments) : null, promo_end_date: null,
    }
    try { await store.addAccount(a); await refresh(); onDone() } catch (e2) { setErr(t('error', { e: (e2 as Error).message })) }
  }
  const kinds: AccountKind[] = ['chequing', 'savings', 'cash', 'credit_card', 'line_of_credit', 'loan', 'financing']
  return (
    <form className="card form" onSubmit={submit}>
      <h2>{t('addAccount')}</h2>
      <Field label={t('accountName')}><input value={f.name} onChange={set('name')} placeholder="CIBC Visa" /></Field>
      <div className="grid-2">
        <Field label={t('accountType')}><select value={f.kind} onChange={set('kind')}>{kinds.map((k) => <option key={k} value={k}>{t(`k_${k}`)}</option>)}</select></Field>
        <Field label={t('currency')}><select value={f.currency} onChange={set('currency')}>{['CAD', 'USD', 'UAH'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label={t('last4')}><input inputMode="numeric" maxLength={4} value={f.last4} onChange={set('last4')} /></Field>
        <Field label={credit ? t('owedNow') : t('openingBalance')}><input inputMode="decimal" value={f.balance} onChange={set('balance')} /></Field>
        {credit && !fin && <Field label={t('creditLimit')}><input inputMode="decimal" value={f.limit} onChange={set('limit')} /></Field>}
        {credit && <Field label={t('interestRate')}><input inputMode="decimal" value={f.rate} onChange={set('rate')} /></Field>}
        {credit && <Field label={t('paymentDay')}><input inputMode="numeric" value={f.day} onChange={set('day')} /></Field>}
        {credit && <Field label={t('minPayment')}><input inputMode="decimal" value={f.payment} onChange={set('payment')} /></Field>}
        {fin && <Field label={t('installments')}><input inputMode="numeric" value={f.installments} onChange={set('installments')} /></Field>}
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row-actions"><button type="submit" className="btn primary">{t('save')}</button><button type="button" className="btn" onClick={onDone}>{t('cancel')}</button></div>
    </form>
  )
}
