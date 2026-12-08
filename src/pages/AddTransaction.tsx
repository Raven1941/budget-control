import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { suggestCategory } from '../lib/budget'
import { todayISO } from '../lib/demoStore'
import { isCredit } from '../lib/types'
import type { Currency, Direction, NewTransaction } from '../lib/types'
import { DEFAULT_FX } from '../lib/money'
import { CatIcon, Field, Icon, ICONS } from '../components/ui'


export default function AddTransaction() {
  const { accounts, categories, rules, store, refresh, me, transactions } = useData()
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const editing = transactions.find((x) => x.id === params.get('id'))
  const active = accounts.filter((a) => !a.archived)
  const cashAccts = active.filter((a) => !isCredit(a.kind))
  const creditAccts = active.filter((a) => isCredit(a.kind))

  const [direction, setDirection] = useState<Direction>(editing?.direction ?? (['income', 'transfer'].includes(params.get('type') ?? '') ? params.get('type') as Direction : 'expense'))
  const [amount, setAmount] = useState(editing ? String(editing.amount) : params.get('amount') ?? '')
  const [merchant, setMerchant] = useState(editing?.merchant ?? '')
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? '')
  const [date, setDate] = useState(editing?.txn_date ?? todayISO())
  const [accountId, setAccountId] = useState(editing?.account_id ?? (params.get('type') ? cashAccts[0]?.id : active[0]?.id) ?? '')
  const [toAccountId, setToAccountId] = useState(editing?.to_account_id ?? params.get('to') ?? creditAccts[0]?.id ?? '')
  const [fx, setFx] = useState(editing ? String(editing.fx_rate) : '1')
  const [remember, setRemember] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const account = accounts.find((a) => a.id === accountId)
  const currency: Currency = account?.currency ?? 'CAD'
  useEffect(() => { if (!editing) setFx(String(DEFAULT_FX[currency])) }, [currency, editing])

  const cats = useMemo(() => categories.filter((c) => !c.archived && (direction === 'income' ? c.kind === 'income' : c.kind !== 'income')), [categories, direction])

  // auto-suggest category from learned rules
  useEffect(() => {
    if (editing || !merchant) return
    const s = suggestCategory(merchant, rules)
    if (s) setCategoryId(s)
  }, [merchant, rules, editing])

  const fromList = direction === 'transfer' ? cashAccts : direction === 'income' ? cashAccts : active

  async function submit(e: FormEvent) {
    e.preventDefault()
    const amt = Number(amount.replace(',', '.'))
    if (!(amt > 0)) return setErr(t('amount') + ': ' + t('required'))
    if (direction !== 'transfer' && !categoryId) return setErr(t('category') + ': ' + t('required'))
    const tx: NewTransaction = {
      account_id: accountId, direction, to_account_id: direction === 'transfer' ? toAccountId : null,
      category_id: direction === 'transfer' ? null : categoryId, member_user_id: editing?.member_user_id ?? me?.user_id ?? null,
      txn_date: date, amount: amt, currency, fx_rate: Number(fx) || 1, merchant: merchant || null, note: null,
      source: editing?.source ?? 'manual', status: 'confirmed',
    }
    try {
      if (editing) await store.updateTransaction(editing.id, tx); else await store.addTransaction(tx)
      if (remember && merchant && categoryId) await store.addRule({ pattern: merchant.toLowerCase().trim(), category_id: categoryId })
      await refresh()
      nav(-1)
    } catch (e2) { setErr(t('error', { e: (e2 as Error).message })) }
  }

  const tabs: [Direction, string][] = [['expense', t('expense')], ['income', t('incomeF')], ['transfer', t('debtPayment')]]

  return (
    <form className="page" onSubmit={submit}>
      <header className="page-head">
        <button type="button" className="link strong" onClick={() => nav(-1)}>{t('cancel')}</button>
        <h1 className="h-sm">{editing ? t('edit') : t('newTransaction')}</h1>
        {editing ? <span style={{ width: 52 }} /> : <Link to="/scan" className="icon-btn" aria-label={t('scanReceipt')}><Icon d={ICONS.camera} /></Link>}
      </header>
      <div className="segmented" role="tablist">
        {tabs.map(([d, label]) => (
          <button key={d} type="button" role="tab" aria-selected={direction === d} className={direction === d ? 'on' : ''}
            onClick={() => { setDirection(d); setCategoryId(''); if (d !== 'expense' && account && isCredit(account.kind)) setAccountId(cashAccts[0]?.id ?? '') }}>{label}</button>
        ))}
      </div>
      <label className="amount-input">
        <span className="muted small">{t('amount')} ({currency})</span>
        <input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
      </label>
      {direction !== 'transfer' && (
        <Field label={t('merchant')}><input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Sobeys" /></Field>
      )}
      {direction !== 'transfer' && (
        <div className="field">
          <span>{t('category')}</span>
          <div className="cat-grid" role="radiogroup" aria-label={t('category')}>
            {cats.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={categoryId === c.id} className={`cat-tile ${categoryId === c.id ? 'on' : ''}`} onClick={() => setCategoryId(c.id)}>
                <CatIcon category={c} size="sm" /><span>{catName(c, lang)}</span>
              </button>
            ))}
            <Link to="/categories" className="cat-tile add"><span className="cat-ico sm"><Icon d={ICONS.plus} size={18} /></span><span>{t('newCategory')}</span></Link>
          </div>
        </div>
      )}
      <Field label={t('date')}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label={direction === 'expense' ? t('paidWith') : direction === 'income' ? t('depositTo') : t('payFrom')}>
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {fromList.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''} ({t(`k_${a.kind}`)})</option>)}
        </select>
      </Field>
      {direction === 'transfer' && (
        <Field label={t('payTo')}>
          <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            {creditAccts.map((a) => <option key={a.id} value={a.id}>{a.name} ({t(`k_${a.kind}`)})</option>)}
          </select>
        </Field>
      )}
      {currency !== 'CAD' && (
        <Field label={`${t('fxRate')} (1 ${currency} = ? CAD)`}><input inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} /></Field>
      )}
      {direction === 'expense' && account && isCredit(account.kind) && <p className="note">{t('creditRule')}</p>}
      {direction !== 'transfer' && merchant && categoryId && (
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('alwaysCategory', { m: merchant })}</label>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <button type="submit" className="btn primary lg">{t('save')}</button>
    </form>
  )
}
