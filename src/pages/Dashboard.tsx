import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { isSplit, txParts } from '../lib/split'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney, daysInMonth } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { monthTrend } from '../lib/budget'
import { upcoming, addDaysISO } from '../lib/recurring'
import { useRelDate } from '../lib/useRelDate'
import { catStyle } from '../lib/catStyle'
import { Bar, Card, CatIcon, Icon, ICONS, SourceBadge } from '../components/ui'
import { Donut, Trend } from '../components/charts'
import { MonthPicker } from '../components/MonthPicker'

export default function Dashboard() {
  const { summary, transactions, categories, household, accounts, me, month, recurring, joinRequests } = useData()
  const { t, lang } = useI18n()
  const rel = useRelDate()
  if (!summary) return null
  const loc = lang === 'ru' ? 'ru-RU' : 'en-CA'
  const m = (n: number) => fmtMoney(n, lang)
  const m0 = (n: number) => new Intl.NumberFormat(loc, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n)
  const today = todayISO()
  const daysLeft = today.slice(0, 7) === summary.month.slice(0, 7) ? daysInMonth(summary.month) - Number(today.slice(8)) + 1 : 0
  const usedPct = summary.totalBudget > 0 ? (summary.spent / summary.totalBudget) * 100 : 0
  const recent = [...transactions].sort((a, b) => (a.txn_date < b.txn_date ? 1 : -1)).slice(0, 5)
  const catById = new Map(categories.map((c) => [c.id, c]))
  const accById = new Map(accounts.map((a) => [a.id, a]))

  const spentLines = [...summary.categories].filter((l) => l.spent > 0).sort((a, b) => b.spent - a.spent)
  const top = spentLines.slice(0, 5)
  const rest = spentLines.slice(5).reduce((s, l) => s + l.spent, 0)
  const slices = [
    ...top.map((l) => ({ label: catName(l.category, lang), value: l.spent, color: catStyle(l.category).color })),
    ...(rest > 0 ? [{ label: '…', value: rest, color: '#94A3B8' }] : []),
  ]
  const trend = monthTrend(transactions, month, 6)
  const prevSpent = trend[trend.length - 2]?.spent ?? 0
  const delta = prevSpent > 0 ? Math.round(((summary.spent - prevSpent) / prevSpent) * 100) : null
  const shortMonth = (k: string) => new Date(k + 'T12:00').toLocaleDateString(loc, { month: 'short' }).replace('.', '')
  const soon = upcoming(recurring, summary.credit, today, 14).filter((x) => x.direction !== 'income' && x.date <= addDaysISO(today, 14)).slice(0, 4)
  const firstName = me?.display_name?.split(' ')[0]

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">{firstName ? t('hello', { n: firstName }) : household?.name}</div>
          <MonthPicker />
        </div>
        <Link to="/settings" className="avatar" aria-label={t('settings')}>{(firstName ?? household?.name ?? '?').charAt(0).toUpperCase()}</Link>
      </header>

      <div className="hero">
        <div className="row-between">
          <div className="muted-inv small">{t('leftInBudget')}</div>
          {delta != null && <span className="pill">{delta > 0 ? '▲' : '▼'} {t('vsLastMonth', { x: `${Math.abs(delta)}%` })}</span>}
        </div>
        <div className={`hero-num ${summary.leftInBudget < 0 ? 'neg' : ''}`}>{m(summary.leftInBudget)}</div>
        {daysLeft > 0 && <div className="hero-sub">{t('daysLeft', { n: daysLeft })} · {t('perDay', { x: m(summary.dailyAllowance) })}</div>}
        <Bar pct={usedPct} tone={usedPct > 100 ? 'over' : 'ok'} />
        <div className="hero-row small">
          <span>{t('spent')} <b>{m(summary.spent)}</b></span>
          <span>{t('income')} <b>{m(summary.income)}</b></span>
        </div>
      </div>

      <nav className="quick" aria-label="Quick actions">
        <Link to="/add"><span className="q-ico"><Icon d={ICONS.plus} /></span>{t('expense')}</Link>
        <Link to="/scan"><span className="q-ico"><Icon d={ICONS.camera} /></span>{t('scan')}</Link>
        <Link to="/bills"><span className="q-ico"><Icon d={ICONS.calendar} /></span>{t('nav_bills')}</Link>
        <Link to="/budgets"><span className="q-ico"><Icon d={ICONS.pie} /></span>{t('nav_budgets')}</Link>
      </nav>

      {joinRequests.length > 0 && (
        <Link to="/settings" className="review-banner" style={{ background: 'var(--teal-soft)', borderColor: 'var(--teal-light)' }}>
          <span className="dot" style={{ background: 'var(--teal)' }}><Icon d={ICONS.users} size={18} /></span>
          <span className="grow">{t('wantsToJoin', { n: joinRequests[0].display_name })}</span><span className="strong" style={{ color: 'var(--teal-ink)' }}>{t('review')} →</span>
        </Link>
      )}

      {summary.reviewCount > 0 && (
        <Link to="/activity?filter=review" className="review-banner">
          <span className="dot">{summary.reviewCount}</span>
          <span className="grow">{t('needsReview', { n: summary.reviewCount })}</span><span className="strong">{t('review')} →</span>
        </Link>
      )}

      {soon.length > 0 && (
        <Card className="list-card">
          <div className="row-between" style={{ paddingTop: 14 }}><h2>{t('upcomingBills')}</h2><Link to="/bills" className="small strong">{t('seeAll')}</Link></div>
          {soon.map((x) => (
            <Link key={x.key} to="/bills" className="tx-row" style={{ color: 'inherit' }}>
              <CatIcon category={x.kind === 'credit' ? null : catById.get(x.categoryId ?? '')} size="sm" />
              <div className="grow"><div className="strong ellipsis">{x.name}</div><div className={`small ${x.overdue ? 'text-over strong' : 'muted'}`}>{rel(x.date)}</div></div>
              <div className="amt">{fmtMoney(x.amount, lang)}</div>
            </Link>
          ))}
        </Card>
      )}

      <Card>
        <h2>{t('spendingByCategory')}</h2>
        {slices.length === 0 ? <div className="empty"><div className="big">🧾</div>{t('noTxYet')}</div> : (
          <div className="donut-wrap">
            <Donut slices={slices} center={t('expenses')} total={m0(summary.spent)} />
            <div className="legend">
              {slices.map((s) => (
                <div key={s.label} className="legend-row">
                  <span className="legend-dot" style={{ background: s.color }} />
                  <span className="grow ellipsis">{s.label}</span>
                  <span className="strong">{summary.spent > 0 ? Math.round((s.value / summary.spent) * 100) : 0}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="row-between"><h2>{t('budgetByCategory')}</h2><Link to="/budgets" className="small strong">{t('seeAll')}</Link></div>
        {summary.categories.length === 0 && <p className="muted">{t('noBudget')}</p>}
        {summary.categories.map((l) => (
          <div key={l.category.id} className="cat-line">
            <div className="cat-head">
              <CatIcon category={l.category} size="sm" />
              <div className="grow">
                <div className="row-between">
                  <span className="strong ellipsis">{catName(l.category, lang)}</span>
                  <span className={`small ${l.over ? 'text-over strong' : 'muted'}`}>{m(l.spent)}{l.limit > 0 && ` / ${m0(l.limit)}`}</span>
                </div>
                <Bar pct={l.pct} tone={l.over ? 'over' : l.warn ? 'warn' : 'ok'} />
              </div>
            </div>
          </div>
        ))}
      </Card>

      <Card>
        <div className="row-between">
          <h2>{t('last6Months')}</h2>
          <div className="legend-inline"><span><i className="legend-dot" style={{ background: 'var(--teal-light)' }} />{t('income')}</span><span><i className="legend-dot" style={{ background: 'var(--teal)' }} />{t('expenses')}</span></div>
        </div>
        <Trend points={trend} current={month} label={shortMonth} />
      </Card>

      <Card>
        <div className="row-between"><h2>{t('creditAndDebts')}</h2><Link to="/credit" className="small strong">{t('seeAll')}</Link></div>
        <div className="stat-grid">
          <div className="stat-box"><div className="muted small">{t('totalOwed')}</div><div className="stat">{m(summary.totalOwed)}</div></div>
          <div className="stat-box"><div className="muted small">{t('dueThisMonth')}</div><div className="stat">{m(summary.totalDue)}</div></div>
          <div className="stat-box"><div className="muted small">{t('interestThisMonth')}</div><div className="stat text-over">{m(summary.totalInterest)}</div></div>
          <div className="stat-box"><div className="muted small">{t('cashAfterPayments')}</div><div className="stat">{m(summary.cashAfterPayments)}</div></div>
        </div>
      </Card>

      <Card className="list-card">
        <div className="row-between" style={{ paddingTop: 14 }}><h2>{t('recent')}</h2><Link to="/activity" className="small strong">{t('seeAll')}</Link></div>
        {recent.length === 0 && <div className="empty">{t('noTxYet')}</div>}
        {recent.map((x) => {
          const c = catById.get(x.category_id ?? '')
          return (
            <Link key={x.id} to={`/add?id=${x.id}`} className="tx-row" style={{ color: 'inherit' }}>
              <CatIcon category={x.direction === 'transfer' ? null : c} />
              <div className="grow">
                <div className="strong ellipsis">{x.merchant || (x.to_account_id ? `→ ${accById.get(x.to_account_id)?.name ?? ''}` : catName(c, lang))}</div>
                <div className="muted small">{new Date(x.txn_date + 'T12:00').toLocaleDateString(loc, { day: 'numeric', month: 'short' })} · {x.direction === 'transfer' ? t('debtPayment') : isSplit(x) ? t('splitCats', { n: txParts(x).length }) : catName(c, lang)} <SourceBadge source={x.source} /></div>
              </div>
              <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(x.amount, lang, x.currency)}</div>
            </Link>
          )
        })}
      </Card>
    </div>
  )
}
