import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { isSplit, txParts } from '../lib/split'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { receiptMatches } from '../lib/receipts'
import type { Receipt } from '../lib/types'
import { Card, CatIcon, Icon, ICONS } from '../components/ui'
import { ItemsTable } from './Scan'

export default function Receipts() {
  const { store, categories, transactions, me } = useData()
  const { t, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState<Receipt[] | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [q, setQ] = useState('')
  const openId = params.get('id')
  const canEdit = me?.role !== 'viewer'

  const load = useCallback(async () => {
    try { setList(await store.receipts()); setFailed(false) } catch { setList((l) => l ?? []); setFailed(true) }
  }, [store])
  useEffect(() => { void load() }, [load])

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const shown = useMemo(() => (list ?? []).filter((r) => receiptMatches(r, q)), [list, q])
  const groups = useMemo(() => {
    const m = new Map<string, Receipt[]>()
    for (const r of shown) {
      const k = (r.purchase_date ?? r.created_at).slice(0, 7)
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m.entries()]
  }, [shown])
  const monthLabel = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { month: 'long', year: 'numeric' })
  const dayLabel = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' }) : '')
  const open = list?.find((r) => r.id === openId) ?? null

  if (open) {
    return <ReceiptDetail r={open} canEdit={canEdit} onClose={() => setParams({})} onDeleted={async () => { setParams({}); await load() }}
      category={catById.get(open.category_id ?? '') ?? null} txn={transactions.find((x) => x.id === open.transaction_id) ?? null} />
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('receipts')}</h1>
        {canEdit && list !== null && <Link to="/scan" className="icon-btn primary" aria-label={t('scanReceipt')}><Icon d={ICONS.camera} /></Link>}
      </header>
      {list === null && <p className="note">{t('needsMigration4')}</p>}
      {failed && <p className="error" role="alert">{t('loadFailed')} <button type="button" className="link small" onClick={() => void load()}>{t('checkAgain')}</button></p>}
      {list === undefined && <div className="center" style={{ padding: 40 }}><div className="spinner" aria-label="Loading" /></div>}
      {list && (
        <>
          <label className="search"><Icon d={ICONS.search} size={18} />
            <input className="search-input" type="search" aria-label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchReceipts')} />
          </label>
          {shown.length === 0 && <Card><div className="empty"><div className="big">🧾</div>{list.length === 0 ? t('noReceipts') : t('noResults')}</div></Card>}
          {groups.map(([ym, rs]) => (
            <section key={ym}>
              <div className="section-title"><h2 className="cap">{monthLabel(ym)}</h2><span className="muted small">{fmtMoney(rs.reduce((s, r) => s + (r.currency === 'CAD' ? r.total ?? 0 : 0), 0), lang)}</span></div>
              <Card className="list-card">
                {rs.map((r) => (
                  <button key={r.id} type="button" className="tx-row receipt-row" onClick={() => setParams({ id: r.id })}>
                    <CatIcon category={catById.get(r.category_id ?? '') ?? null} />
                    <div className="grow">
                      <div className="strong ellipsis">{r.merchant || t('receipts')}</div>
                      <div className="small muted ellipsis">{dayLabel(r.purchase_date)}{r.purchase_time ? ` · ${r.purchase_time.slice(0, 5)}` : ''}{r.items.length ? ` · ${t('items', { n: r.items.length })}` : ''}{r.doc_type === 'invoice' ? ` · ${t('invoice')}` : ''}</div>
                    </div>
                    <div className="right">
                      <div className="strong">{r.total != null ? fmtMoney(r.total, lang, r.currency) : '—'}</div>
                      {r.transaction_id && <div className="tiny text-ok">✓ {t('linked')}</div>}
                    </div>
                  </button>
                ))}
              </Card>
            </section>
          ))}
        </>
      )}
    </div>
  )
}

function ReceiptDetail({ r, canEdit, category, txn, onClose, onDeleted }: {
  r: Receipt; canEdit: boolean; category: import('../lib/types').Category | null; txn: import('../lib/types').Transaction | null
  onClose: () => void; onDeleted: () => Promise<void>
}) {
  const { store, categories } = useData()
  const cats = new Map(categories.map((c) => [c.id, c]))
  const { t, lang } = useI18n()
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    store.receiptFileUrl(r.file_path).then((u) => { if (live) setUrl(u) }).catch(() => {})
    return () => { live = false }
  }, [store, r.file_path])
  const isPdf = r.file_type === 'application/pdf'
  const row = (label: string, value: string | null | undefined) => value ? <div className="kv"><span className="muted">{label}</span><span className="strong">{value}</span></div> : null

  async function del() {
    if (!window.confirm(t('confirmDelete'))) return
    setBusy(true)
    try { await store.deleteReceipt(r); await onDeleted() } finally { setBusy(false) }
  }

  return (
    <div className="page">
      <header className="page-head">
        <button type="button" className="icon-btn" aria-label={t('cancel')} onClick={onClose}><Icon d={ICONS.back} /></button>
        <h1 className="grow ellipsis">{r.merchant || t('receipts')}</h1>
      </header>
      <div className="hero receipt-hero">
        <div className="muted-inv small">{r.purchase_date ?? ''}{r.purchase_time ? ` · ${r.purchase_time.slice(0, 5)}` : ''}</div>
        <div className="hero-num">{r.total != null ? fmtMoney(r.total, lang, r.currency) : '—'}</div>
        {r.address && <div className="muted-inv small">{r.address}</div>}
      </div>
      {url && (isPdf
        ? <a className="btn" href={url} target="_blank" rel="noreferrer">📄 {t('openOriginal')}</a>
        : <a href={url} target="_blank" rel="noreferrer" className="receipt-img"><img src={url} alt={r.merchant ?? ''} /></a>)}
      <Card>
        {txn && isSplit(txn)
          ? row(t('category'), txParts(txn).map((p) => `${catName(cats.get(p.category_id), lang)} ${fmtMoney(p.amount, lang, txn.currency)}`).join(' · '))
          : row(t('category'), category ? catName(category, lang) : null)}
        {row(t('subtotal'), r.subtotal != null ? fmtMoney(r.subtotal, lang, r.currency) : null)}
        {row(t('tax'), r.tax != null ? fmtMoney(r.tax, lang, r.currency) : null)}
        {row(t('payment'), [r.payment_method, r.card_last4 ? `•••• ${r.card_last4}` : null].filter(Boolean).join(' ') || null)}
        {row(t('linked'), txn ? `${txn.merchant ?? ''} · ${txn.txn_date}` : null)}
        {row(t('note'), r.note)}
      </Card>
      {r.items.length > 0 && (
        <>
          <div className="section-title"><h2>{t('items', { n: r.items.length })}</h2></div>
          <Card className="list-card"><ItemsTable items={r.items} currency={r.currency} /></Card>
        </>
      )}
      {!isPdf && url && <a className="btn" href={url} target="_blank" rel="noreferrer">{t('openOriginal')}</a>}
      {canEdit && <button type="button" className="btn danger" disabled={busy} onClick={del}>{t('delete')}</button>}
    </div>
  )
}
