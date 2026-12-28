import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney, DEFAULT_FX } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { suggestCategory } from '../lib/learn'
import { findExisting, idFromRef, parseAlerts, parseStatementCsv, type ImportRow } from '../lib/bankImport'
import { Card, CatIcon, Field, Icon, ICONS } from '../components/ui'

type Mode = 'alert' | 'csv'
interface Line { row: ImportRow; accountId: string; categoryId: string | null; state: 'new' | 'dup' | 'payment'; on: boolean }

/** Paste CIBC alerts (email or SMS) or upload a CIBC CSV: new lines go to "To review", lines already in the app are skipped. */
export default function Import() {
  const { accounts, categories, transactions, rules, store, refresh, me, household } = useData()
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const active = accounts.filter((a) => !a.archived)
  const [mode, setMode] = useState<Mode>('alert')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [accountId, setAccountId] = useState(active[0]?.id ?? '')
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [offs, setOffs] = useState<Record<number, boolean>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  const lines: Line[] = useMemo(() => {
    if (!rows) return []
    const taken = new Set<string>()
    return rows.map((row, i) => {
      const acc = (row.last4 && active.find((a) => a.last4 === row.last4)) || active.find((a) => a.id === accountId)
      const aId = acc?.id ?? accountId
      const hit = row.isPayment ? null : findExisting(row, aId, transactions, taken)
      if (hit) taken.add(hit.tx.id)
      const state: Line['state'] = row.isPayment ? 'payment' : hit ? 'dup' : 'new'
      const categoryId = row.direction === 'expense' ? suggestCategory(row.merchant, rules, transactions) : null
      return { row, accountId: aId, categoryId, state, on: state === 'new' ? offs[i] !== false : state === 'dup' && offs[i] === true }
    })
  }, [rows, active, accountId, transactions, rules, offs])
  const chosen = lines.filter((l) => l.on)

  const read = (src: string, m: Mode) => {
    const r = m === 'alert' ? parseAlerts(src, todayISO()) : parseStatementCsv(src, todayISO())
    setRows(r); setOffs({}); setErr(r.length ? null : t('importNothing'))
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    setFileName(f.name)
    try { read(await f.text(), 'csv') } catch (e) { setErr(t('error', { e: (e as Error).message })) }
  }

  async function save() {
    if (!chosen.length || busy) return
    if (chosen.some((l) => !l.accountId)) return setErr(t('needAccount'))
    setBusy(true); setErr(null)
    try {
      for (const l of chosen) {
        const acc = accounts.find((a) => a.id === l.accountId)
        const ref = `${l.accountId}:${l.row.ref}`
        await store.addTransaction({
          id: await idFromRef(household?.id ?? 'local', ref),
          account_id: l.accountId, direction: l.row.direction, to_account_id: null, category_id: l.categoryId,
          member_user_id: me?.user_id ?? null, txn_date: l.row.txn_date, amount: l.row.amount,
          currency: acc?.currency ?? 'CAD', fx_rate: DEFAULT_FX[acc?.currency ?? 'CAD'], merchant: l.row.merchant, note: null,
          source: mode === 'alert' ? 'cibc_email' : 'csv', status: 'review', external_ref: ref,
        })
      }
      await refresh()
      nav('/activity?filter=review')
    } catch (e) {
      setErr(t('error', { e: e instanceof Error ? e.message : String(e) }))
      setBusy(false)
    }
  }

  const counts = { new: lines.filter((l) => l.state === 'new').length, dup: lines.filter((l) => l.state === 'dup').length, pay: lines.filter((l) => l.state === 'payment').length }

  return (
    <div className="page">
      <header className="page-head">
        <button type="button" className="icon-btn" aria-label={t('cancel')} onClick={() => nav(-1)}><Icon d={ICONS.back} /></button>
        <h1 className="h-sm">{t('importBank')}</h1>
        <span style={{ width: 44 }} />
      </header>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'alert'} className={mode === 'alert' ? 'on' : ''} onClick={() => { setMode('alert'); setRows(null) }}>{t('pasteAlerts')}</button>
        <button type="button" role="tab" aria-selected={mode === 'csv'} className={mode === 'csv' ? 'on' : ''} onClick={() => { setMode('csv'); setRows(null) }}>{t('bankCsv')}</button>
      </div>

      {mode === 'alert' ? (
        <Card className="form">
          <p className="muted small" style={{ margin: 0 }}>{t('pasteHint')}</p>
          <textarea className="paste" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="CIBC: A purchase of $96.32 was made on your card ending in 1234 at SOBEYS on Dec 7." />
          <button type="button" className="btn primary" disabled={!text.trim()} onClick={() => read(text, 'alert')}>{t('readAlerts')}</button>
        </Card>
      ) : (
        <Card className="form">
          <p className="muted small" style={{ margin: 0 }}>{t('csvHint')}</p>
          <label className="btn file-btn"><Icon d={ICONS.upload} size={18} />{fileName || t('chooseCsv')}
            <input type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(f) }} />
          </label>
        </Card>
      )}

      <Field label={mode === 'alert' ? t('importAccountAlert') : t('importAccountCsv')}>
        <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {active.map((a) => <option key={a.id} value={a.id}>{a.name}{a.last4 ? ` ••${a.last4}` : ''} ({t(`k_${a.kind}`)})</option>)}
        </select>
      </Field>

      {err && <p className="error" role="alert">{err}</p>}

      {lines.length > 0 && (
        <>
          <div className="sum-strip"><span>{t('importFound', { n: lines.length })}</span><span>{t('importNew', { n: counts.new })}{counts.dup ? ` · ${t('importDup', { n: counts.dup })}` : ''}</span></div>
          <Card className="list-card">
            {lines.map((l, i) => {
              const acc = accounts.find((a) => a.id === l.accountId)
              return (
                <label key={i} className={`tx-row import-row ${l.on ? '' : 'off'}`}>
                  <input type="checkbox" checked={l.on} disabled={l.state === 'payment'} onChange={(e) => setOffs({ ...offs, [i]: e.target.checked })}
                    aria-label={l.row.merchant} />
                  <CatIcon category={l.categoryId ? catById.get(l.categoryId) : undefined} size="sm" />
                  <div className="grow">
                    <div className="strong ellipsis">{l.row.merchant}</div>
                    <div className="muted small">
                      {new Date(l.row.txn_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })} · {acc?.name}{acc?.last4 ? ` ••${acc.last4}` : ''}
                      {l.categoryId && ` · ${catName(catById.get(l.categoryId), lang)}`}
                    </div>
                    {l.state === 'dup' && <span className="badge src-manual">{t('alreadyInApp')}</span>}
                    {l.state === 'payment' && <span className="badge src-manual">{t('cardPaymentSkip')}</span>}
                  </div>
                  <div className={`amt ${l.row.direction}`}>{l.row.direction === 'income' ? '+' : '−'}{fmtMoney(l.row.amount, lang, acc?.currency)}</div>
                </label>
              )
            })}
          </Card>
          <div className="sticky-save">
            <button type="button" className="btn primary lg" disabled={!chosen.length || busy} onClick={() => void save()}>
              {busy ? t('saving') : t('addToReview', { n: chosen.length })}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
