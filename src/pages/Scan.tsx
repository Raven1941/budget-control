import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName, type TKey } from '../lib/i18n'
import { fmtMoney, DEFAULT_FX } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { ruleToLearn, suggestFor } from '../lib/learn'
import { accountFromLast4, categoryFromHint, findMatchingTransaction, normalizeScan, prepareFile } from '../lib/receipts'
import type { Currency, ScanResult } from '../lib/types'
import { Card, Field, Icon, ICONS } from '../components/ui'
import { SplitEditor } from '../components/SplitEditor'
import { finishSplit, parseAmount, rebalance, remaining, splitFields, splitFromItems, startSplit, type SplitState } from '../lib/split'
import type { TxSplit } from '../lib/types'

type Stage = 'pick' | 'upload' | 'read' | 'review' | 'saving'
type Link_ = 'link' | 'new' | 'none'

const ERRS: Record<string, TKey> = { no_key: 'errNoKey', quota: 'errQuota', not_deployed: 'errNotDeployed', bad_key: 'errBadKey' }

export default function Scan() {
  const { store, categories, accounts, transactions, refresh, me, rules } = useData()
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const camRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [stage, setStage] = useState<Stage>('pick')
  const [preview, setPreview] = useState<string | null>(null)
  const [fileType, setFileType] = useState('image/jpeg')
  const [path, setPath] = useState<string | null>(null)
  const [scan, setScan] = useState<ScanResult>(normalizeScan({}))
  const [warn, setWarn] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState({ merchant: '', date: todayISO(), time: '', total: '', tax: '', currency: 'CAD' as Currency, category: '', account: '', address: '', note: '' })
  const [linkMode, setLinkMode] = useState<Link_>('new')
  const [showItems, setShowItems] = useState(false)
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set())
  const [split, setSplit] = useState<SplitState | null>(null)
  const [splitSuggested, setSplitSuggested] = useState(false)
  const totalNum = parseAmount(form.total)

  const cats = categories.filter((c) => !c.archived && c.kind !== 'income')
  const active = accounts.filter((a) => !a.archived)
  const match = useMemo(() => findMatchingTransaction({ total: parseAmount(form.total) || null, purchase_date: form.date || null, merchant: form.merchant },
    transactions, linkedIds), [form.total, form.date, form.merchant, transactions, linkedIds])

  // the matching entry can disappear when the total or date is corrected: then a new expense is made
  const mode: Link_ = linkMode === 'link' && !match ? 'new' : linkMode

  async function onFile(f: File | undefined) {
    if (!f) return
    setErr(null); setWarn(null); setStage('upload')
    try {
      const { blob, type } = await prepareFile(f)
      setFileType(type)
      setPreview(type === 'application/pdf' ? null : URL.createObjectURL(blob))
      const p = await store.uploadReceiptFile(blob, type)
      setPath(p)
      // receipts already linked to transactions, so we don't offer them twice
      const linkedNow = store.receipts().then((rs) => new Set((rs ?? []).map((r) => r.transaction_id).filter((x): x is string => !!x))).catch(() => new Set<string>())
      setStage('read')
      let r: ScanResult = normalizeScan({})
      try {
        r = await store.scanReceipt(p, cats.map((c) => c.name_en))
      } catch (e) {
        const [code, detail] = (e as Error).message.split('|')
        setWarn(t(ERRS[code] ?? 'errScan') + (detail && !ERRS[code] ? ` (${detail})` : ''))
      }
      const linked = await linkedNow
      setLinkedIds(linked)
      apply(r, linked)
      setStage('review')
    } catch (e) {
      setErr(t('error', { e: (e as Error).message })); setStage('pick')
    }
  }

  function apply(r: ScanResult, linked: Set<string>) {
    setScan(r)
    const acc = accountFromLast4(r.card_last4, active) ?? active.find((a) => a.kind === 'credit_card')?.id ?? active[0]?.id ?? ''
    const next = {
      merchant: r.merchant ?? '', date: r.purchase_date ?? todayISO(), time: r.purchase_time ?? '', total: r.total != null ? r.total.toFixed(2) : '',
      tax: r.tax != null ? r.tax.toFixed(2) : '', currency: (r.currency ?? accounts.find((a) => a.id === acc)?.currency ?? 'CAD') as Currency,
      // a category you chose for this store before wins over the AI's guess
      category: (() => { const s = suggestFor(r.merchant, rules, transactions); return s && cats.some((c) => c.id === s.category_id) ? s.category_id : null })() ?? categoryFromHint(r.category_hint, cats) ?? '', account: acc, address: r.address ?? '', note: '',
    }
    setForm(next)
    // the AI gives each item a category: offer a ready split when the bill covers several
    const lines = splitFromItems(r.items, r.total, cats, next.category || null)
    setSplit(lines ? { lines, auto: null } : null)
    setSplitSuggested(!!lines)
    const m = findMatchingTransaction({ total: r.total, purchase_date: r.purchase_date, merchant: r.merchant }, transactions, linked)
    setLinkMode(m ? 'link' : 'new')
  }

  const ids = useRef({ path: '', tx: '', receipt: '' })

  async function save() {
    if (!path || stage === 'saving') return
    const total = parseAmount(form.total)
    if (mode === 'new' && !form.account) return setErr(t('needAccount'))
    if (mode === 'new' && !(total > 0)) return setErr(t('total') + ': ' + t('required'))
    let parts: TxSplit[] | null = null
    if (split && mode !== 'none') {
      const r = finishSplit(total, split.lines)
      if ('error' in r) return setErr(t(r.error, { x: fmtMoney(remaining(total, split.lines), lang, form.currency) }))
      parts = r.parts
    }
    if (mode === 'new' && !parts && !form.category) return setErr(t('category') + ': ' + t('required'))
    const cat = parts ? splitFields(parts) : null
    setErr(null); setStage('saving')
    // Same ids for every try of this receipt: a retry after an error can never save it twice.
    if (ids.current.path !== path) ids.current = { path, tx: crypto.randomUUID(), receipt: crypto.randomUUID() }
    try {
      let txId: string | null = null
      if (mode === 'link' && match) {
        txId = match.id
        await store.updateTransaction(match.id, { status: 'confirmed', ...(cat ?? (form.category && !match.category_id ? { category_id: form.category } : {})), ...(match.merchant ? {} : { merchant: form.merchant || null }) })
      } else if (mode === 'new') {
        txId = await store.addTransactionReturningId({
          id: ids.current.tx,
          account_id: form.account, direction: 'expense', to_account_id: null, ...(cat ?? { category_id: form.category }), member_user_id: me?.user_id ?? null,
          txn_date: form.date, amount: total, currency: form.currency, fx_rate: DEFAULT_FX[form.currency] ?? 1, merchant: form.merchant || null,
          note: form.note || null, source: fileType === 'application/pdf' ? 'pdf' : 'receipt', status: 'confirmed',
        })
      }
      const id = await store.addReceipt({
        id: ids.current.receipt,
        transaction_id: txId, file_path: path, file_type: fileType, doc_type: scan.doc_type, merchant: form.merchant || null, address: form.address || null,
        purchase_date: form.date || null, purchase_time: form.time || null, currency: form.currency, subtotal: scan.subtotal, tax: parseAmount(form.tax) || null,
        total: total || null, payment_method: scan.payment_method, card_last4: scan.card_last4, items: scan.items, category_id: cat?.category_id ?? (form.category || null),
        language: scan.language, note: form.note || null,
      })
      const learn = mode !== 'none' && !parts ? ruleToLearn(form.merchant, form.category, rules) : null
      if (learn) await store.addRule(learn).catch(() => {})
      await refresh()
      nav(`/receipts?id=${id}`, { replace: true })
    } catch (e) {
      const msg = (e as Error).message
      setErr(msg === 'needs_migration_7' ? t('needsMigration7') : t('error', { e: msg })); setStage('review')
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  return (
    <div className="page">
      <header className="page-head">
        <button type="button" className="link strong" onClick={() => nav(-1)}>{t('cancel')}</button>
        <h1 className="h-sm">{t('scanReceipt')}</h1>
        <Link to="/receipts" className="link strong small">{t('receipts')}</Link>
      </header>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(f) }} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(f) }} />

      {stage === 'pick' && (
        <>
          <button type="button" className="scan-drop" onClick={() => camRef.current?.click()}>
            <span className="scan-ico"><Icon d={ICONS.camera} size={34} /></span>
            <span className="strong">{t('takePhoto')}</span>
            <span className="muted small">{t('scanHint')}</span>
          </button>
          <button type="button" className="btn lg" onClick={() => fileRef.current?.click()}><Icon d={ICONS.receipt} size={18} />{t('choosePhoto')}</button>
        </>
      )}

      {(stage === 'upload' || stage === 'read') && (
        <Card className="scan-wait">
          {preview ? <img src={preview} alt="" className="scan-preview" /> : <div className="big">📄</div>}
          <div className="scan-progress"><div className="spinner" /><span className="strong">{stage === 'upload' ? t('uploading') : t('reading')}</span></div>
        </Card>
      )}

      {(stage === 'review' || stage === 'saving') && (
        <>
          {warn ? <p className="error">{warn}</p> : <p className="note">✨ {t('checkFields')}</p>}
          <Card className="form">
            <div className="row-between gap">
              {preview ? <img src={preview} alt="" className="scan-thumb" /> : <div className="scan-thumb pdf">PDF</div>}
              <div className="grow">
                <Field label={t('store')}><input value={form.merchant} onChange={set('merchant')} placeholder="Sobeys" /></Field>
              </div>
            </div>
            <div className="grid-2">
              <Field label={t('total')}><input inputMode="decimal" value={form.total} onChange={(e) => { set('total')(e); if (split) setSplit(rebalance(parseAmount(e.target.value), split)) }} placeholder="0.00" style={{ fontWeight: 700 }} /></Field>
              <Field label={t('currency')}><select value={form.currency} onChange={set('currency')}>{['CAD', 'USD', 'UAH'].map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={t('date')}><input type="date" value={form.date} onChange={set('date')} /></Field>
              <Field label={t('time')}><input type="time" value={form.time} onChange={set('time')} /></Field>
              <Field label={t('tax')}><input inputMode="decimal" value={form.tax} onChange={set('tax')} placeholder="0.00" /></Field>
              {!split && (
                <Field label={t('category')}>
                  <select value={form.category} onChange={set('category')}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{catName(c, lang)}</option>)}</select>
                </Field>
              )}
            </div>
            {split ? (
              <>
                {splitSuggested && <p className="note">{t('splitFromItems')}</p>}
                <SplitEditor total={totalNum} currency={form.currency} state={split} onChange={setSplit} categories={cats}
                  onCancel={() => { setForm({ ...form, category: split.lines.find((l) => l.category_id)?.category_id ?? form.category }); setSplit(null); setSplitSuggested(false) }} />
              </>
            ) : (
              <button type="button" className="btn sm split-btn" onClick={() => setSplit(startSplit(totalNum, form.category))}>
                <Icon d={ICONS.split} size={16} />{t('splitBill')}
              </button>
            )}
            <Field label={t('address')}><input value={form.address} onChange={set('address')} /></Field>
            {(scan.payment_method || scan.card_last4) && <div className="muted small">{t('payment')}: {scan.payment_method ?? ''}{scan.card_last4 ? ` ••${scan.card_last4}` : ''}</div>}
            {scan.items.length > 0 && (
              <div>
                <button type="button" className="link small" onClick={() => setShowItems(!showItems)}>{showItems ? '▾' : '▸'} {t('items', { n: scan.items.length })}</button>
                {showItems && <ItemsTable items={scan.items} currency={form.currency} />}
              </div>
            )}
            <Field label={t('note')}><input value={form.note} onChange={set('note')} /></Field>
          </Card>

          <Card className="menu-list">
            {match && (
              <label className="menu-item choice">
                <input type="radio" name="link" checked={mode === 'link'} onChange={() => setLinkMode('link')} />
                <span className="grow"><span className="strong">{t('linkTo')}</span><br />
                  <span className="muted small">{match.merchant ?? '—'} · {new Date(match.txn_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })} · −{fmtMoney(match.amount, lang, match.currency)}</span></span>
              </label>
            )}
            <label className="menu-item choice">
              <input type="radio" name="link" checked={mode === 'new'} onChange={() => setLinkMode('new')} />
              <span className="grow"><span className="strong">{t('createExpense')}</span>
                {mode === 'new' && (
                  <select className="search-input" style={{ paddingLeft: 12, marginTop: 8 }} aria-label={t('paidWith')} value={form.account} onChange={set('account')}>
                    {active.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''}</option>)}
                  </select>
                )}
              </span>
            </label>
            <label className="menu-item choice">
              <input type="radio" name="link" checked={mode === 'none'} onChange={() => setLinkMode('none')} />
              <span className="grow strong">{t('receiptOnly')}</span>
            </label>
          </Card>
          {err && <p className="error" role="alert">{err}</p>}
          <button type="button" className="btn primary lg" disabled={stage === 'saving'} onClick={save}>{stage === 'saving' ? '…' : t('saveReceipt')}</button>
        </>
      )}
      {stage === 'pick' && err && <p className="error" role="alert">{err}</p>}
    </div>
  )
}

export function ItemsTable({ items, currency }: { items: ScanResult['items']; currency: Currency }) {
  const { lang } = useI18n()
  return (
    <div className="items-table">
      {items.map((i, k) => (
        <div key={k} className="item-row">
          <span className="grow">{i.name}{i.quantity && i.quantity !== 1 ? <span className="muted"> × {i.quantity}</span> : null}</span>
          <span className="strong">{i.total != null ? fmtMoney(i.total, lang, currency) : ''}</span>
        </div>
      ))}
    </div>
  )
}
