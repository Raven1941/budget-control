import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { isSplit, txParts } from '../lib/split'
import type { Transaction } from '../lib/types'
import { CatIcon, Icon, ICONS, SourceBadge } from './ui'

/** Bottom sheet with every detail of one transaction, plus Edit and Delete. */
export function TxSheet({ tx, onClose, onDelete }: { tx: Transaction; onClose: () => void; onDelete: () => void }) {
  const { categories, accounts, members, me } = useData()
  const { t, lang } = useI18n()
  const canEdit = me?.role !== 'viewer'
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    document.documentElement.classList.add('sheet-open') // the list behind must not scroll
    return () => { window.removeEventListener('keydown', k); document.documentElement.classList.remove('sheet-open') }
  }, [onClose])
  const cat = categories.find((c) => c.id === tx.category_id)
  const acc = accounts.find((a) => a.id === tx.account_id)
  const to = tx.to_account_id ? accounts.find((a) => a.id === tx.to_account_id) : null
  const who = members.find((m) => m.user_id === tx.member_user_id)?.display_name
  const date = new Date(tx.txn_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const sign = tx.direction === 'income' ? '+' : tx.direction === 'expense' ? '−' : ''
  const rows: [string, string | undefined | null][] = [
    [t('date'), date],
    [tx.direction === 'transfer' ? t('payFrom') : t('paidWith'), acc ? `${acc.name}${acc.last4 ? ` ••${acc.last4}` : ''}` : null],
    [t('payTo'), to?.name],
    [t('member'), who],
    [t('note'), tx.note],
  ]
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet tx-sheet" role="dialog" aria-modal="true" aria-label={tx.merchant ?? t('transactions')} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden="true" />
        <div className="tx-sheet-head">
          <CatIcon category={tx.direction === 'transfer' ? null : cat} size="lg" />
          <div className="grow">
            <div className="strong tx-sheet-title">{tx.merchant || (to ? `→ ${to.name}` : catName(cat, lang))}</div>
            <div className="muted small">{tx.direction === 'transfer' ? t('debtPayment') : isSplit(tx) ? t('splitCats', { n: txParts(tx).length }) : catName(cat, lang)} <SourceBadge source={tx.source} /></div>
          </div>
          <button type="button" className="icon-btn" aria-label={t('close')} onClick={onClose}><Icon d={ICONS.x} size={18} /></button>
        </div>
        <div className={`tx-sheet-amt amt ${tx.direction}`}>{sign}{fmtMoney(tx.amount, lang, tx.currency)}</div>
        {isSplit(tx) && (
          <div className="detail-list">
            {txParts(tx).map((p) => (
              <div key={p.category_id} className="detail-row"><span className="row-gap"><CatIcon category={categories.find((c) => c.id === p.category_id)} size="xs" />{catName(categories.find((c) => c.id === p.category_id), lang)}</span><b>{fmtMoney(p.amount, lang, tx.currency)}</b></div>
            ))}
          </div>
        )}
        <div className="detail-list">
          {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="detail-row"><span className="muted">{k}</span><span className="strong right">{v}</span></div>)}
        </div>
        {canEdit && (
          <div className="sheet-actions">
            <button type="button" className="btn danger-outline" onClick={onDelete}>{t('delete')}</button>
            <Link to={`/add?id=${tx.id}`} className="btn primary">{t('edit')}</Link>
          </div>
        )}
      </div>
    </div>
  )
}
