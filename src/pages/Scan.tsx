import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName, type TKey } from '../lib/i18n'
import { fmtMoney, DEFAULT_FX } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { accountFromLast4, categoryFromHint, findMatchingTransaction, normalizeScan, prepareFile } from '../lib/receipts'
import type { Currency, ScanResult } from '../lib/types'
import { Card, Field, Icon, ICONS } from '../components/ui'

type Stage = 'pick' | 'upload' | 'read' | 'review' | 'saving'
type Link_ = 'link' | 'new' | 'none'

const ERRS: Record<string, TKey> = { no_key: 'errNoKey', quota: 'errQuota', not_deployed: 'errNotDeployed', bad_key: 'errBadKey' }

export default function Scan() {
  const { store, categories, accounts, transactions, refresh, me } = useData()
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

  const cats = categories.filter((c) => !c.archived && c.kind !== 'income')
  const active = accounts.filter((a) => !a.archived)
  const match = useMemo(() => findMatchingTransaction({ total: Number(form.total.replace(',', '.')) || null, purchase_date: form.date || null, merchant: form.merchant },
    transactions, linkedIds), [form.total, form.date, form.merchant, transactions, linkedIds])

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
      store.receipts().then((rs) => setLinkedIds(new Set((rs ?? []).map((r) => r.transaction_id).filter((x): x is string => !!x)))).catch(() => {})
      setStage('read')
      let r: ScanResult = normalizeScan({})
      try {
        r = await store.scanReceipt(p, cats.map((c) => c.name_en))
      } catch (e) {
        const [code, detail] = (e as Error).message.split('|')
        setWarn(t(ERRS[code] ?? 'errScan') + (detail && !ERRS[code] ? ` (${detail})` : ''))
      }
      apply(r)
      setStage('review')
    } catch (e) {
      setErr(t('error', { e: (e as Error).message })); setStage('pick')
    }
  }

  function apply(r: ScanResult) {
    setScan(r)
    const acc = accountFromLast4(r.card_last4, active) ?? active.find((a) => a.kind === 'credit_card')?.id ?? active[0]?.id ?? ''
    const next = {
      merchant: r.merchant ?? '', date: r.purchase_date ?? todayISO(), time: r.purchase_time ?? '', total: r.total != null ? r.total.toFixed(2) : '',
      tax: r.tax != null ? r.tax.toFixed(2) : '', currency: (r.currency ?? accounts.find((a) => a.id === acc)?.currency ?? 'CAD') as Currency,
      category: categoryFromHint(r.category_hint, cats) ?? '', account: acc, address: r.address ?? '', note: '',
    }
    setForm(next)
    const m = findMatchingTransaction({ total: r.total, purchase_date: r.purchase_date, merchant: r.merchant }, transactions, linkedIds)
    setLinkMode(m ? 'link' : 'new')
  }

  async function save() {
    if (!path) return
    const total = Number(form.total.replace(',', '.'))
    if (linkMode === 'new' && !(total > 0)) return setErr(t('total') + ': ' + t('required'))
    if (linkMode === 'new' && !form.category) return setErr(t('category') + ': ' + t('required'))
    setErr(null); setStage('saving')
    try {
      let txId: string | null = null
      if (linkMode === 'link' && match) {
        txId = match.id
        await store.updateTransaction(match.id, { status: 'confirmed', ...(form.category && !match.category_id ? { category_id: form.category } : {}), ...(match.merchant ? {} : { merchant: form.merchant || null }) })
      } else if (linkMode === 'new') {
        txId = await store.addTransactionReturningId({
          account_id: form.account, direction: 'expense', to_account_id: null, category_id: form.category, member_user_id: me?.user_id ?? null,
          txn_date: form.date, amount: total, currency: form.currency, fx_rate: DEFAULT_FX[form.currency] ?? 1, merchant: form.merchant || null,
          note: form.note || null, source: fileType === 'application/pdf' ? 'pdf' : 'receipt', status: 'confirmed',
        })
      }
      const id = await store.addReceipt({
        transaction_id: txId, file_path: path, file_type: fileType, doc_type: scan.doc_type, merchant: form.merchant || null, address: form.address || null,
        purchase_date: form.date || null, purchase_time: form.time || null, currency: form.currency, subtotal: scan.subtotal, tax: Number(form.tax.replace(',', '.')) || null,
        total: total || null, payment_method: scan.payment_method, card_last4: scan.card_last4, items: scan.items, category_id: form.category || null,
        language: scan.language, note: form.note || null,
      })
      await refresh()
      nav(`/receipts?id=${id}`, { replace: true })
    } catch (e) {
      setErr(t('error', { e: (e as Error).message })); setStage('review')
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
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => onFile(e.target.files?.[0])} />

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
              <Field label={t('total')}><input inputMode="decimal" value={form.total} onChange={set('total')} placeholder="0.00" style={{ fontWeight: 700 }} /></Field>
              <Field label={t('currency')}><select value={form.currency} onChange={set('currency')}>{['CAD', 'USD', 'UAH'].map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={t('date')}><input type="date" value={form.date} onChange={set('date')} /></Field>
              <Field label={t('time')}><input type="time" value={form.time} onChange={set('time')} /></Field>
              <Field label={t('tax')}><input inputMode="decimal" value={form.tax} onChange={set('tax')} placeholder="0.00" /></Field>
              <Field label={t('category')}>
                <select value={form.category} onChange={set('category')}><option value="">—</option>{cats.map((c) => <option key={c.id} value={c.id}>{catName(c, lang)}</option>)}</select>
              </Field>
            </div>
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
                <input type="radio" name="link" checked={linkMode === 'link'} onChange={() => setLinkMode('link')} />
                <span className="grow"><span className="strong">{t('linkTo')}</span><br />
                  <span className="muted small">{match.merchant ?? '—'} · {new Date(match.txn_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })} · −{fmtMoney(match.amount, lang, match.currency)}</span></span>
              </label>
            )}
            <label className="menu-item choice">
              <input type="radio" name="link" checked={linkMode === 'new'} onChange={() => setLinkMode('new')} />
              <span className="grow"><span className="strong">{t('createExpense')}</span>
                {linkMode === 'new' && (
                  <select className="search-input" style={{ paddingLeft: 12, marginTop: 8 }} aria-label={t('paidWith')} value={form.account} onChange={set('account')}>
                    {active.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''}</option>)}
                  </select>
                )}
              </span>
            </label>
            <label className="menu-item choice">
              <input type="radio" name="link" checked={linkMode === 'none'} onChange={() => setLinkMode('none')} />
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
