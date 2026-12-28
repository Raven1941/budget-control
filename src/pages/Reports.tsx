import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { firstDataMonth, monthTrend, topAndOther } from '../lib/budget'
import { catStyle } from '../lib/catStyle'
import { Card, CatIcon } from '../components/ui'
import { Donut, Trend } from '../components/charts'
import { MonthPicker } from '../components/MonthPicker'

/** Charts and totals moved off Home: spending by category, 6-month trend, credit summary. */
export default function Reports() {
  const { summary, transactions, month } = useData()
  const { t, lang } = useI18n()
  const [openRest, setOpenRest] = useState(false)
  if (!summary) return null
  const loc = lang === 'ru' ? 'ru-RU' : 'en-CA'
  const m = (n: number) => fmtMoney(n, lang)
  const m0 = (n: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n)

  // Top 4 categories + one grey slice for the rest. That slice is named "N more categories",
  // so it is not confused with the real "Other" category; tap it to see what is inside.
  type Slice = { key: string; label: string; value: number; color: string; rest?: Slice[] }
  const slices = topAndOther<Slice>(
    summary.categories.map((l) => ({ key: l.category?.id ?? 'none', label: catName(l.category, lang), value: l.spent, color: catStyle(l.category).color })),
    4, (sum, rest) => ({ key: 'rest', label: t('moreCats', { n: rest.length }), value: sum, color: '#94A3B8', rest }))
  // Every category as a bar under the donut, biggest first (the longest bar = the biggest category).
  const catBars = summary.categories.filter((l) => l.spent > 0).sort((a, b) => b.spent - a.spent)
  const pct = (v: number) => `${summary.spent > 0 ? Math.round((v / summary.spent) * 100) : 0}%`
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
              {slices.map((s) => s.rest ? (
                <div key={s.key}>
                  <button type="button" className="legend-row legend-toggle" aria-expanded={openRest} onClick={() => setOpenRest(!openRest)}>
                    <span className="legend-dot" style={{ background: s.color }} />
                    <span className="grow legend-name">{s.label}{'\u00a0'}{openRest ? '▴' : '▾'}</span>
                    <span className="strong">{pct(s.value)}</span>
                  </button>
                  {openRest && (
                    <div className="legend-sub">
                      {s.rest.map((r) => (
                        <div key={r.key} className="legend-row">
                          <span className="legend-dot" style={{ background: r.color }} />
                          <span className="grow legend-name">{r.label}<span className="muted"> · {m(r.value)}</span></span>
                          <span>{pct(r.value)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div key={s.key} className="legend-row">
                  <span className="legend-dot" style={{ background: s.color }} />
                  <span className="grow legend-name">{s.label}</span>
                  <span className="strong">{pct(s.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {catBars.length > 0 && (
          <div className="cat-bars">
            <h3 className="muted small">{t('whereMoneyGoes')}</h3>
            {catBars.map((l) => (
              // Tap a row: the transactions behind this total (this category, this report month).
              <Link key={l.category.id} to={`/activity?cat=${encodeURIComponent(l.category.id)}&month=1`} className="cat-bar" aria-label={`${catName(l.category, lang)} ${m(l.spent)}`}>
                <CatIcon category={l.category} size="sm" />
                <div className="grow">
                  <div className="row-between small"><span className="strong ellipsis">{catName(l.category, lang)}</span><span><b>{m(l.spent)}</b><span className="muted"> · {pct(l.spent)}</span></span></div>
                  <div className="bar"><div className="bar-fill" style={{ width: `${Math.max(2, (l.spent / catBars[0].spent) * 100)}%`, background: catStyle(l.category).color }} /></div>
                </div>
                <span className="cat-bar-go" aria-hidden="true">›</span>
              </Link>
            ))}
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
