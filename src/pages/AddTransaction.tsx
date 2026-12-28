import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { knownMerchants, merchantKey, reviewFits, ruleToLearn, suggestFor } from '../lib/learn'
import { todayISO } from '../lib/demoStore'
import { isCredit } from '../lib/types'
import type { Currency, Direction, NewTransaction } from '../lib/types'
import { DEFAULT_FX } from '../lib/money'
import { addDaysISO } from '../lib/recurring'
import { CatIcon, Field, Icon, ICONS } from '../components/ui'
import { SplitEditor } from '../components/SplitEditor'
import { finishSplit, isSplit, parseAmount, rebalance, remaining, splitFields, startSplit, txParts, type SplitState } from '../lib/split'
import { fmtMoney } from '../lib/money'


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
  const [remember, setRemember] = useState(true)
  // true once the person taps a category: a learned suggestion never overrides their own choice
  const picked = useRef(!!editing)
  const [split, setSplit] = useState<SplitState | null>(editing && isSplit(editing)
    ? { lines: editing.splits!.map((p) => ({ category_id: p.category_id, amount: p.amount.toFixed(2) })), auto: null } : null)
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // One id per new entry, made once when the form opens. A double tap or a resend after a lost answer
  // writes the same id again, and the database ignores it, so the entry is never saved twice.
  const newId = useRef(crypto.randomUUID())
  const busy = useRef(false)

  const account = accounts.find((a) => a.id === accountId)
  const currency: Currency = account?.currency ?? 'CAD'
  // an edited entry keeps its own rate until another currency is picked
  const editedCurrency = editing?.currency
  useEffect(() => { if (currency !== editedCurrency) setFx(String(DEFAULT_FX[currency])) }, [currency, editedCurrency])

  // Most used categories (last 90 days) come first, so the usual ones are one tap away.
  const cats = useMemo(() => {
    const since = addDaysISO(todayISO(), -90)
    const uses = new Map<string, number>()
    for (const x of transactions) if (x.txn_date >= since) for (const p of txParts(x)) uses.set(p.category_id, (uses.get(p.category_id) ?? 0) + 1)
    return categories.filter((c) => !c.archived && (direction === 'income' ? c.kind === 'income' : c.kind !== 'income'))
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.sort - b.sort)
  }, [categories, direction, transactions])
  const today = todayISO(), yesterday = addDaysISO(today, -1)
  const dateLabel = new Date(date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { weekday: 'short', day: 'numeric', month: 'short', ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) })

  // Learned categories: fill in the category this merchant had before (a remembered rule, else your history).
  const suggestion = useMemo(() => (direction === 'transfer' ? null : suggestFor(merchant, rules, transactions)), [merchant, rules, transactions, direction])
  const suggestionFits = !!suggestion && cats.some((c) => c.id === suggestion.category_id)
  useEffect(() => {
    if (picked.current || !suggestion || !suggestionFits) return
    setCategoryId(suggestion.category_id)
  }, [suggestion, suggestionFits])
  const merchants = useMemo(() => knownMerchants(transactions), [transactions])
  const toLearn = direction === 'transfer' ? null : ruleToLearn(merchant, categoryId, rules)

  // an entry on a hidden account keeps showing that account
  const withCurrent = (list: typeof accounts, id: string) => {
    const cur = accounts.find((a) => a.id === id)
    return cur?.archived ? [...list, cur] : list
  }
  const fromList = withCurrent(direction === 'expense' ? active : cashAccts, accountId)
  const toList = withCurrent(creditAccts, toAccountId)

  const total = parseAmount(amount)
  const splitting = direction === 'expense' && split != null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    const amt = total
    if (!(amt > 0)) return setErr(t('amount') + ': ' + t('required'))
    if (!accountId || (direction === 'transfer' && !toAccountId)) return setErr(t('needAccount'))
    let cat: { category_id: string | null; splits?: NewTransaction['splits'] } = { category_id: direction === 'transfer' ? null : categoryId }
    if (splitting) {
      const r = finishSplit(amt, split.lines)
      if ('error' in r) return setErr(t(r.error, { x: fmtMoney(remaining(amt, split.lines), lang, currency) }))
      cat = splitFields(r.parts)
    } else if (direction !== 'transfer' && !categoryId) return setErr(t('category') + ': ' + t('required'))
    // only send `splits` when there is one now or there was one before (to clear it)
    if (!cat.splits && !(editing && isSplit(editing))) delete cat.splits
    else cat.splits = cat.splits ?? null
    const tx: NewTransaction = {
      account_id: accountId, direction, to_account_id: direction === 'transfer' ? toAccountId : null,
      ...cat, member_user_id: editing?.member_user_id ?? me?.user_id ?? null,
      txn_date: date, amount: amt, currency, fx_rate: Number(fx.replace(',', '.')) || 1, merchant: merchant.trim() || null, note: editing?.note ?? null,
      source: editing?.source ?? 'manual', status: 'confirmed',
    }
    busy.current = true; setSaving(true); setErr(null)
    try {
      if (editing) await store.updateTransaction(editing.id, tx); else await store.addTransaction({ ...tx, id: newId.current })
      if (remember && !splitting && toLearn) {
        await store.addRule(toLearn)
        // entries waiting in "To review" from the same store get the category too
        for (const x of reviewFits(toLearn, transactions)) if (x.id !== editing?.id) await store.updateTransaction(x.id, { category_id: toLearn.category_id })
      }
      await refresh()
      nav(-1)
    } catch (e2) {
      const msg = (e2 as Error).message
      setErr(msg === 'needs_migration_7' ? t('needsMigration7') : t('error', { e: msg }))
      busy.current = false; setSaving(false)
    }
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
            onClick={() => { setDirection(d); setCategoryId(''); picked.current = false; setSplit(null); if (d !== 'expense' && account && isCredit(account.kind)) setAccountId(cashAccts[0]?.id ?? '') }}>{label}</button>
        ))}
      </div>
      <label className="amount-input">
        <span className="muted small">{t('amount')} ({currency})</span>
        <input inputMode="decimal" enterKeyHint="next" autoFocus={!editing} value={amount} onChange={(e) => { setAmount(e.target.value); if (split) setSplit(rebalance(parseAmount(e.target.value), split)) }} placeholder="0.00" />
      </label>
      {direction !== 'transfer' && (
        <Field label={t('merchant')}>
          <input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Sobeys" list="known-merchants" autoComplete="off" />
          <datalist id="known-merchants">{merchants.map((m) => <option key={m} value={m} />)}</datalist>
        </Field>
      )}
      {splitting && (
        <SplitEditor total={total} currency={currency} state={split} onChange={setSplit} categories={cats}
          onCancel={() => { setCategoryId(split.lines.find((l) => l.category_id)?.category_id ?? categoryId); setSplit(null) }} />
      )}
      {direction !== 'transfer' && !splitting && (
        <div className="field">
          <span>{t('category')}</span>
          {suggestion && suggestionFits && categoryId === suggestion.category_id && (
            <span className="learn-hint"><Icon d={ICONS.sparkle} size={14} />{suggestion.from === 'rule' ? t('learnedRule', { m: suggestion.pattern }) : t('learnedFrom', { n: suggestion.uses })}</span>
          )}
          <div className="cat-grid" role="radiogroup" aria-label={t('category')}>
            {cats.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={categoryId === c.id} className={`cat-tile ${categoryId === c.id ? 'on' : ''}`} onClick={() => { picked.current = true; setCategoryId(c.id) }}>
                <CatIcon category={c} size="sm" /><span>{catName(c, lang)}</span>
              </button>
            ))}
            <Link to="/categories" className="cat-tile add"><span className="cat-ico sm"><Icon d={ICONS.plus} size={18} /></span><span>{t('newCategory')}</span></Link>
          </div>
          {direction === 'expense' && (
            <button type="button" className="btn sm split-btn" onClick={() => setSplit(startSplit(total, categoryId))}>
              <Icon d={ICONS.split} size={16} />{t('splitBill')}
            </button>
          )}
        </div>
      )}
      <div className="field">
        <span>{t('date')} · <b className="date-read">{dateLabel}</b></span>
        <div className="date-row">
          <button type="button" className={`chip ${date === today ? 'chip-on' : ''}`} onClick={() => setDate(today)}>{t('today')}</button>
          <button type="button" className={`chip ${date === yesterday ? 'chip-on' : ''}`} onClick={() => setDate(yesterday)}>{t('yesterday')}</button>
          <input type="date" className="grow" aria-label={t('date')} lang={lang === 'ru' ? 'ru' : 'en-CA'} value={date} max={addDaysISO(today, 366)} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </div>
      <Field label={direction === 'expense' ? t('paidWith') : direction === 'income' ? t('depositTo') : t('payFrom')}>
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {fromList.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''} ({t(`k_${a.kind}`)})</option>)}
        </select>
      </Field>
      {direction === 'transfer' && (
        <Field label={t('payTo')}>
          <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
            {toList.map((a) => <option key={a.id} value={a.id}>{a.name} ({t(`k_${a.kind}`)})</option>)}
          </select>
        </Field>
      )}
      {currency !== 'CAD' && (
        <Field label={`${t('fxRate')} (1 ${currency} = ? CAD)`}><input inputMode="decimal" value={fx} onChange={(e) => setFx(e.target.value)} /></Field>
      )}
      {direction === 'expense' && account && isCredit(account.kind) && <p className="note">{t('creditRule')}</p>}
      {!splitting && toLearn && (
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />{t('alwaysCategory', { m: merchantKey(merchant) })}</label>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="sticky-save">
        <button type="submit" className="btn primary lg" disabled={saving}>{saving ? t('saving') : total > 0 ? `${t('save')} · ${fmtMoney(total, lang, currency)}` : t('save')}</button>
      </div>
    </form>
  )
}
