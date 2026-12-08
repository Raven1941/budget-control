import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { isCredit } from '../lib/types'
import type { Transaction } from '../lib/types'
import { Card, Icon, ICONS, SourceBadge } from '../components/ui'

type Filter = 'all' | 'review' | 'credit' | 'income'

export default function Activity() {
  const { transactions, categories, accounts, members, store, refresh, me } = useData()
  const { t, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filter') as Filter) || 'all'
  const [q, setQ] = useState('')
  const catById = new Map(categories.map((c) => [c.id, c]))
  const accById = new Map(accounts.map((a) => [a.id, a]))
  const memberName = (id: string | null) => members.find((x) => x.user_id === id)?.display_name ?? ''
  const canEdit = me?.role !== 'viewer'

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...transactions]
      .filter((x) => filter === 'all'
        || (filter === 'review' && x.status === 'review')
        || (filter === 'credit' && isCredit(accById.get(x.account_id)?.kind ?? 'cash') && x.direction === 'expense')
        || (filter === 'income' && x.direction === 'income'))
      .filter((x) => !needle || (x.merchant ?? '').toLowerCase().includes(needle) || String(x.amount).includes(needle))
      .sort((a, b) => (a.txn_date < b.txn_date ? 1 : a.txn_date > b.txn_date ? -1 : 0))
  }, [transactions, filter, q, accById])

  const groups = new Map<string, Transaction[]>()
  for (const r of rows) groups.set(r.txn_date, [...(groups.get(r.txn_date) ?? []), r])

  const confirm = async (x: Transaction) => { await store.updateTransaction(x.id, { status: 'confirmed' }); await refresh() }
  const remove = async (x: Transaction) => { await store.deleteTransaction(x.id); await refresh() }
  const fmtDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { weekday: 'short', day: 'numeric', month: 'short' })

  const chips: [Filter, string][] = [['all', t('all')], ['review', `${t('toReview')} · ${transactions.filter((x) => x.status === 'review').length}`], ['credit', t('credit')], ['income', t('incomeF')]]

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('transactions')}</h1>
        {canEdit && <Link to="/add" className="icon-btn primary" aria-label={t('newTransaction')}><Icon d={ICONS.plus} /></Link>}
      </header>
      <label className="field"><span>{t('search')}</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} />
      </label>
      <div className="chips">
        {chips.map(([f, label]) => (
          <button key={f} type="button" className={`chip ${filter === f ? (f === 'review' ? 'chip-warn' : 'chip-on') : ''}`} onClick={() => setParams(f === 'all' ? {} : { filter: f })}>{label}</button>
        ))}
      </div>

      {[...groups.entries()].map(([date, list]) => (
        <div key={date}>
          <div className="day-label">{fmtDate(date)}</div>
          <Card className="list-card">
            {list.map((x) => {
              const acc = accById.get(x.account_id)
              const to = x.to_account_id ? accById.get(x.to_account_id) : null
              return (
                <div key={x.id} className={`tx-row ${x.status === 'review' ? 'is-review' : ''}`}>
                  <div className="grow">
                    <div className="strong">{x.merchant || (to ? `→ ${to.name}` : catName(catById.get(x.category_id ?? ''), lang))}</div>
                    <div className="muted small">
                      {x.direction === 'transfer' ? t('debtPayment') : catName(catById.get(x.category_id ?? ''), lang)} · {acc?.name}{acc?.last4 ? ` ••${acc.last4}` : ''} · {memberName(x.member_user_id)} <SourceBadge source={x.source} />
                    </div>
                    {x.status === 'review' && canEdit && (
                      <div className="row-actions">
                        <button type="button" className="btn primary sm" onClick={() => confirm(x)}>{t('confirm')}</button>
                        <Link to={`/add?id=${x.id}`} className="btn sm">{t('change')}</Link>
                      </div>
                    )}
                  </div>
                  <div className="col-end">
                    <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(x.amount, lang, x.currency)}</div>
                    {canEdit && x.status !== 'review' && (
                      <div className="row-actions">
                        <Link to={`/add?id=${x.id}`} className="link small">{t('edit')}</Link>
                        <button type="button" className="link small danger" onClick={() => remove(x)}>{t('delete')}</button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </Card>
        </div>
      ))}
    </div>
  )
}
