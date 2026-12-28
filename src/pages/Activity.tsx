import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { todayISO } from '../lib/demoStore'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { isCredit } from '../lib/types'
import type { Transaction } from '../lib/types'
import { todayISO } from '../lib/demoStore'
import { Card, CatIcon, Icon, ICONS, SourceBadge } from '../components/ui'
import { transactionsCsv, downloadText } from '../lib/csv'
import { amountIn, isSplit, txParts } from '../lib/split'
import { SwipeRow } from '../components/SwipeRow'
import { TxSheet } from '../components/TxSheet'
import { useUndoDelete } from '../lib/useUndoDelete'

type Filter = 'all' | 'review' | 'credit' | 'income'

export default function Activity() {
  const { transactions, categories, accounts, members, store, refresh, me, month } = useData()
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') as Filter) || 'all'
  const [q, setQ] = useState('')
  // Reports links here with ?cat=<id>&month=1 to show the transactions behind one category's total.
  const [showFilters, setShowFilters] = useState(() => !!params.get('cat'))
  const [catF, setCatF] = useState(() => params.get('cat') ?? '')
  const [accF, setAccF] = useState('')
  const [memF, setMemF] = useState('')
  const [monthOnly, setMonthOnly] = useState(() => params.get('month') === '1')
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const accById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const memberName = (id: string | null) => members.find((x) => x.user_id === id)?.display_name ?? ''
  const canEdit = me?.role !== 'viewer'
  const [openId, setOpenId] = useState<string | null>(null)
  const { pending, hidden, remove, undo } = useUndoDelete(useCallback(async (id: string) => { await store.deleteTransaction(id); await refresh() }, [store, refresh]))

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...transactions]
      .filter((x) => !hidden.has(x.id))
      .filter((x) => filter === 'all'
        || (filter === 'review' && x.status === 'review')
        || (filter === 'credit' && isCredit(accById.get(x.account_id)?.kind ?? 'cash') && x.direction === 'expense')
        || (filter === 'income' && x.direction === 'income'))
      .filter((x) => !needle || (x.merchant ?? '').toLowerCase().includes(needle) || (x.note ?? '').toLowerCase().includes(needle) || String(x.amount).includes(needle)
        || txParts(x).some((p) => catName(catById.get(p.category_id), lang).toLowerCase().includes(needle)))
      .filter((x) => (!catF || txParts(x).some((p) => p.category_id === catF)) && (!accF || x.account_id === accF || x.to_account_id === accF) && (!memF || x.member_user_id === memF))
      .filter((x) => !monthOnly || x.txn_date.slice(0, 7) === month.slice(0, 7))
      .sort((a, b) => (a.txn_date < b.txn_date ? 1 : a.txn_date > b.txn_date ? -1 : 0))
  }, [transactions, hidden, filter, q, accById, catById, catF, accF, memF, monthOnly, month, lang])
  // With a category filter, a split bill counts only that category's share.
  const shown = (x: Transaction) => amountIn(x, catF)
  const sumOf = (list: Transaction[], dir: Transaction['direction']) => list.filter((x) => x.direction === dir).reduce((s, x) => s + shown(x) * (x.fx_rate || 1), 0)
  const outSum = sumOf(rows, 'expense')
  const inSum = sumOf(rows, 'income')
  const activeFilters = [catF, accF, memF].filter(Boolean).length + (monthOnly ? 1 : 0)
  const exportCsv = () => downloadText(`family-budget-${todayISO()}.csv`, transactionsCsv(rows, { accounts, categories, members, lang }))

  const groups = new Map<string, Transaction[]>()
  for (const r of rows) groups.set(r.txn_date, [...(groups.get(r.txn_date) ?? []), r])

  const confirm = async (x: Transaction) => {
    // without a category it would be missing from the budget: ask for one first
    if (x.direction !== 'transfer' && !x.category_id) return nav(`/add?id=${x.id}`)
    await store.updateTransaction(x.id, { status: 'confirmed' }); await refresh()
  }
  const fmtDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { weekday: 'short', day: 'numeric', month: 'short' })

  const chips: [Filter, string][] = [['all', t('all')], ['review', `${t('toReview')} · ${transactions.filter((x) => x.status === 'review').length}`], ['credit', t('credit')], ['income', t('incomeF')]]

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('transactions')}</h1>
        <div className="row-actions" style={{ marginTop: 0 }}>
          {canEdit && <Link to="/import" className="icon-btn" aria-label={t('importBank')} title={t('importBank')}><Icon d={ICONS.upload} /></Link>}
          <button type="button" className="icon-btn" aria-label={t('exportCsv')} title={t('exportCsv')} onClick={exportCsv}><Icon d={ICONS.download} /></button>
          {canEdit && <Link to="/add" className="icon-btn primary" aria-label={t('newTransaction')}><Icon d={ICONS.plus} /></Link>}
        </div>
      </header>
      <div className="row-between gap">
        <label className="search grow"><Icon d={ICONS.search} size={18} />
          <input className="search-input" type="search" aria-label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} />
        </label>
        <button type="button" className={`icon-btn ${activeFilters ? 'primary' : ''}`} aria-expanded={showFilters} aria-label={t('filters')} onClick={() => setShowFilters(!showFilters)}><Icon d={ICONS.filter} /></button>
      </div>
      {showFilters && (
        <Card className="filters">
          <select className="search-input" style={{ paddingLeft: 12 }} aria-label={t('category')} value={catF} onChange={(e) => setCatF(e.target.value)}>
            <option value="">{t('anyCategory')}</option>
            {categories.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{catName(c, lang)}</option>)}
          </select>
          <select className="search-input" style={{ paddingLeft: 12 }} aria-label={t('accounts')} value={accF} onChange={(e) => setAccF(e.target.value)}>
            <option value="">{t('anyAccount')}</option>
            {accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {members.length > 1 && (
            <select className="search-input" style={{ paddingLeft: 12 }} aria-label={t('member')} value={memF} onChange={(e) => setMemF(e.target.value)}>
              <option value="">{t('anyMember')}</option>
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
            </select>
          )}
          <label className="check"><input type="checkbox" checked={monthOnly} onChange={(e) => setMonthOnly(e.target.checked)} />{month.slice(0, 7) === todayISO().slice(0, 7) ? t('thisMonthOnly') : t('onlyMonthX', { x: new Date(month.slice(0, 7) + '-15T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { month: 'long', year: 'numeric' }) })}</label>
        </Card>
      )}
      <div className="chips">
        {chips.map(([f, label]) => (
          <button key={f} type="button" className={`chip ${filter === f ? (f === 'review' ? 'chip-warn' : 'chip-on') : ''}`} onClick={() => setParams(f === 'all' ? {} : { filter: f })}>{label}</button>
        ))}
      </div>

      <div className="sum-strip"><span>{t('shown', { n: rows.length })}</span><span>{t('outTotal', { x: '' })}<b>{fmtMoney(outSum, lang)}</b> · {t('inTotal', { x: '' })}<b>{fmtMoney(inSum, lang)}</b></span></div>
      {rows.length === 0 && <Card><div className="empty"><div className="big">🔍</div>{transactions.length ? t('noResults') : t('noTxYet')}</div></Card>}
      {[...groups.entries()].map(([date, list]) => (
        <div key={date}>
          <div className="day-label"><span>{fmtDate(date)}</span><span>{(() => { const d = sumOf(list, 'expense'); return d > 0 ? `−${fmtMoney(d, lang)}` : '' })()}</span></div>
          <Card className="list-card">
            {list.map((x) => {
              const acc = accById.get(x.account_id)
              const to = x.to_account_id ? accById.get(x.to_account_id) : null
              return (
                <SwipeRow key={x.id} className={x.status === 'review' ? 'is-review' : ''} onOpen={() => setOpenId(x.id)} onDelete={() => remove(x.id)} deleteLabel={t('delete')} disabled={!canEdit}>
                  <CatIcon category={x.direction === 'transfer' ? null : catById.get((catF && isSplit(x) ? catF : x.category_id) ?? '')} />
                  <div className="grow">
                    <div className="strong ellipsis">{x.merchant || (to ? `→ ${to.name}` : catName(catById.get(x.category_id ?? ''), lang))}</div>
                    <div className="muted small tx-sub"><span className="ellipsis">
                      {x.direction === 'transfer' ? t('debtPayment') : isSplit(x) ? t('splitCats', { n: txParts(x).length }) : catName(catById.get(x.category_id ?? ''), lang)} · {acc?.name}{acc?.last4 ? ` ••${acc.last4}` : ''}{members.length > 1 && memberName(x.member_user_id) ? ` · ${memberName(x.member_user_id)}` : ''}</span>
                    </div>
                    {isSplit(x) && (
                      <div className="split-chips">
                        {txParts(x).map((p) => (
                          <span key={p.category_id} className={`split-chip ${catF === p.category_id ? 'chip-on' : ''}`} title={catName(catById.get(p.category_id), lang)}>
                            <CatIcon category={catById.get(p.category_id)} size="xs" /><span className="sr-only">{catName(catById.get(p.category_id), lang)}</span>{fmtMoney(p.amount, lang, x.currency)}
                          </span>
                        ))}
                      </div>
                    )}
                    {x.status === 'review' && canEdit && (
                      <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="btn primary sm" onClick={() => confirm(x)}>{t('confirm')}</button>
                        <Link to={`/add?id=${x.id}`} className="btn sm">{t('change')}</Link>
                      </div>
                    )}
                  </div>
                  <div className="col-end">
                    <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(shown(x), lang, x.currency)}</div>
                    {shown(x) !== x.amount && <div className="muted small">{t('ofTotal', { x: fmtMoney(x.amount, lang, x.currency) })}</div>}
                    {/* typed by hand is the usual case; only other sources get a label */}
                    {x.source !== 'manual' && <SourceBadge source={x.source} />}
                  </div>
                </SwipeRow>
              )
            })}
          </Card>
        </div>
      ))}
      {openId && (() => { const tx = transactions.find((x) => x.id === openId); return tx ? <TxSheet tx={tx} onClose={() => setOpenId(null)} onDelete={() => { setOpenId(null); remove(tx.id) }} /> : null })()}
      {pending && (
        <div className="toast" role="status">
          <span>{t('deletedTx')}</span>
          <button type="button" className="link strong" onClick={undo}>{t('undo')}</button>
        </div>
      )}
    </div>
  )
}
