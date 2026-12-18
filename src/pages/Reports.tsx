import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { firstDataMonth, monthTrend, topAndOther } from '../lib/budget'
import { catStyle } from '../lib/catStyle'
import { Card } from '../components/ui'
import { Donut, Trend } from '../components/charts'
import { MonthPicker } from '../components/MonthPicker'

/** Charts and totals moved off Home: spending by category, 6-month trend, credit summary. */
export default function Reports() {
  const { summary, transactions, month } = useData()
  const { t, lang } = useI18n()
  if (!summary) return null
  const loc = lang === 'ru' ? 'ru-RU' : 'en-CA'
  const m = (n: number) => fmtMoney(n, lang)
  const m0 = (n: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n)

  const slices = topAndOther(
    summary.categories.map((l) => ({ label: catName(l.category, lang), value: l.spent, color: catStyle(l.category).color })),
    4, (sum) => ({ label: t('otherCats'), value: sum, color: '#94A3B8' }))
  const trend = monthTrend(transactions, month, 6)
  const first = firstDataMonth(transactions)
  const firstLabel = first ? new Date(first + 'T12:00').toLocaleDateString(loc, { month: 'short', year: 'numeric' }).replace('.', '') : ''
  const hasGap = !!first && trend.some((p) => p.month < first)
  const shortMonth = (k: string) => new Date(k + 'T12:00').toLocaleDateString(loc, { month: 'short' }).replace('.', '')
  const prev = trend[trend.length - 2]
  const prevKnown = prev && (!first || prev.month >= first) ? prev.spent : null
  const delta = prevKnown ? Math.round(((summary.spent - prevKnown) / prevKnown) * 100) : null

  return (
    <div className="page">
      <header className="page-head"><MonthPicker /></header>

      <div className="stat-grid">
        <div className="stat-box card"><div className="muted small">{t('spent')}</div><div className="stat">{m(summary.spent)}</div>
          {delta != null && <div className={`small ${delta > 0 ? 'text-red' : 'text-ok'}`}>{delta > 0 ? '▲' : '▼'} {t('vsLastMonth', { x: `${Math.abs(delta)}%` })}</div>}</div>
        <div className="stat-box card"><div className="muted small">{t('income')}</div><div className="stat">{m(summary.income)}</div></div>
      </div>

      <Card>
        <h2>{t('spendingByCategory')}</h2>
        {slices.length === 0 ? <div className="empty">{t('noTxYet')}</div> : (
          <div className="donut-wrap">
            <Donut slices={slices} center={t('expenses')} total={m0(summary.spent)} />
            <div className="legend">
              {slices.map((s) => (
                <div key={s.label} className="legend-row">
                  <span className="legend-dot" style={{ background: s.color }} />
                  <span className="grow legend-name">{s.label}</span>
                  <span className="strong">{summary.spent > 0 ? Math.round((s.value / summary.spent) * 100) : 0}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="row-between">
          <h2>{t('last6Months')}</h2>
          <div className="legend-inline"><span><i className="legend-dot" style={{ background: 'var(--teal-light)' }} />{t('income')}</span><span><i className="legend-dot" style={{ background: 'var(--teal)' }} />{t('expenses')}</span></div>
        </div>
        <Trend points={trend} current={month} label={shortMonth} firstMonth={first} noData={t('noDataBefore', { x: firstLabel })} />
        {hasGap && <p className="muted small" style={{ margin: '10px 0 0' }}>{t('noDataBefore', { x: firstLabel })}</p>}
      </Card>

      <Card>
        <div className="row-between"><h2>{t('creditAndDebts')}</h2><Link to="/credit" className="small strong">{t('seeAll')}</Link></div>
        <div className="stat-grid">
          <div className="stat-box"><div className="muted small">{t('totalOwed')}</div><div className="stat">{m(summary.totalOwed)}</div></div>
          <div className="stat-box"><div className="muted small">{t('dueThisMonth')}</div><div className="stat">{m(summary.totalDue)}</div></div>
          <div className="stat-box"><div className="muted small">{t('interestThisMonth')}</div><div className="stat text-red">{m(summary.totalInterest)}</div></div>
          <div className="stat-box"><div className="muted small">{t('cashAfterPayments')}</div><div className="stat">{m(summary.cashAfterPayments)}</div></div>
        </div>
      </Card>
    </div>
  )
}
