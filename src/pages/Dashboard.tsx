import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { isSplit, txParts } from '../lib/split'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney, fmtMoney0, daysInMonth } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { budgetTone, monthTrend } from '../lib/budget'
import { upcoming, addDaysISO } from '../lib/recurring'
import { useRelDate } from '../lib/useRelDate'
import { Bar, BudgetHint, Card, CatIcon, Icon, ICONS, SourceBadge } from '../components/ui'
import { MonthPicker } from '../components/MonthPicker'
import { useAlerts } from '../lib/useAlerts'
import { GoalCard } from './Goals'

export default function Dashboard() {
  const { summary, current, transactions, categories, household, accounts, me, month, recurring, joinRequests, goals } = useData()
  const alerts = useAlerts()
  const { t, lang } = useI18n()
  const rel = useRelDate()
  if (!summary) return null
  const loc = lang === 'ru' ? 'ru-RU' : 'en-CA'
  const m = (n: number) => fmtMoney(n, lang)
  const m0 = (n: number) => fmtMoney0(n, lang)
  const today = todayISO()
  const daysLeft = today.slice(0, 7) === summary.month.slice(0, 7) ? daysInMonth(summary.month) - Number(today.slice(8)) + 1 : 0
  const usedPct = summary.totalBudget > 0 ? (summary.spent / summary.totalBudget) * 100 : 0
  const recent = [...transactions].sort((a, b) => (a.txn_date < b.txn_date ? 1 : a.txn_date > b.txn_date ? -1 : 0)).slice(0, 3)
  const catById = new Map(categories.map((c) => [c.id, c]))
  const accById = new Map(accounts.map((a) => [a.id, a]))

  const trend = monthTrend(transactions, month, 6)
  const prevSpent = trend[trend.length - 2]?.spent ?? 0
  const delta = prevSpent > 0 ? Math.round(((summary.spent - prevSpent) / prevSpent) * 100) : null
  const soon = upcoming(recurring, current?.credit ?? [], today, 7).filter((x) => x.direction !== 'income' && x.date <= addDaysISO(today, 7)).slice(0, 4)
  // Budgets that need attention first: over, then almost used, then the most used.
  const rank = { over: 0, warn: 1, ok: 2 } as const
  const watch = summary.categories.filter((l) => l.limit > 0)
    .sort((a, b) => rank[budgetTone(a.spent, a.limit)] - rank[budgetTone(b.spent, b.limit)] || b.spent / b.limit - a.spent / a.limit).slice(0, 4)
  const firstName = me?.display_name?.split(' ')[0]

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="eyebrow">{firstName ? t('hello', { n: firstName }) : household?.name}</div>
          <MonthPicker />
        </div>
        <div className="head-actions">
          <Link to="/alerts" className="icon-btn bell" aria-label={`${t('alerts')}${alerts.length ? ` (${alerts.length})` : ''}`}>
            <Icon d={ICONS.bell} size={20} />{alerts.length > 0 && <span className="bell-dot">{alerts.length > 9 ? '9+' : alerts.length}</span>}
          </Link>
          <Link to="/settings" className="avatar" aria-label={t('settings')}>{(firstName ?? household?.name ?? '?').charAt(0).toUpperCase()}</Link>
        </div>
      </header>

      <div className="hero">
        <div className="row-between">
          <div className="muted-inv small">{t('leftInBudget')}</div>
          {delta != null && <span className="pill">{delta > 0 ? '▲' : '▼'} {t('vsLastMonth', { x: `${Math.abs(delta)}%` })}</span>}
        </div>
        <div className={`hero-num ${summary.leftInBudget < 0 ? 'neg' : ''}`}>{m(summary.leftInBudget)}</div>
        {daysLeft > 0 && <div className="hero-sub">{t('daysLeft', { n: daysLeft })} · {t('perDay', { x: m(summary.dailyAllowance) })}</div>}
        <Bar pct={usedPct} tone={budgetTone(summary.spent, summary.totalBudget)} />
        <div className="hero-row small">
          <span>{t('spent')} <b>{m(summary.spent)}</b></span>
          <span>{t('income')} <b>{m(summary.income)}</b></span>
        </div>
      </div>

      <nav className="quick" aria-label="Quick actions">
        <Link to="/add"><span className="q-ico"><Icon d={ICONS.plus} /></span>{t('expense')}</Link>
        <Link to="/scan"><span className="q-ico"><Icon d={ICONS.camera} /></span>{t('scan')}</Link>
        <Link to="/bills"><span className="q-ico"><Icon d={ICONS.calendar} /></span>{t('nav_bills')}</Link>
        <Link to="/reports"><span className="q-ico"><Icon d={ICONS.chart} /></span>{t('reports')}</Link>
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
          <div className="row-between" style={{ paddingTop: 14 }}><h2>{t('billsThisWeek')}</h2><Link to="/bills" className="small strong">{t('seeAll')}</Link></div>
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
        <div className="row-between"><h2>{t('budgetByCategory')}</h2><Link to="/budgets" className="small strong">{t('seeAll')}</Link></div>
        {watch.length === 0 && <p className="muted">{t('noBudget')} · <Link to="/budgets" className="strong">{t('setBudgets')}</Link></p>}
        {watch.map((l) => (
          <div key={l.category.id} className="cat-line">
            <div className="cat-head">
              <CatIcon category={l.category} size="sm" />
              <div className="grow">
                <div className="row-between">
                  <span className="strong ellipsis">{catName(l.category, lang)}</span>
                  <span className={`small ${l.over ? 'text-red strong' : 'muted'}`}>{m(l.spent)} / {m0(l.limit)}</span>
                </div>
                <Bar pct={l.pct} tone={budgetTone(l.spent, l.limit)} />
                <BudgetHint spent={l.spent} limit={l.limit} />
              </div>
            </div>
          </div>
        ))}
        <Link to="/reports" className="see-reports small strong"><Icon d={ICONS.chart} size={16} />{t('seeReports')}</Link>
      </Card>

      {goals.some((g) => !g.archived) && (
        <Card>
          <div className="row-between"><h2>{t('goals')}</h2><Link to="/goals" className="small strong">{t('seeAll')}</Link></div>
          <div className="goals-mini">{goals.filter((g) => !g.archived).slice(0, 2).map((g) => <GoalCard key={g.id} goal={g} compact />)}</div>
        </Card>
      )}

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
                <div className="muted small tx-sub"><span className="ellipsis">{new Date(x.txn_date + 'T12:00').toLocaleDateString(loc, { day: 'numeric', month: 'short' })} · {x.direction === 'transfer' ? t('debtPayment') : isSplit(x) ? t('splitCats', { n: txParts(x).length }) : catName(c, lang)}</span></div>
              </div>
              <div className="col-end">
                <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(x.amount, lang, x.currency)}</div>
                {x.source !== 'manual' && <SourceBadge source={x.source} />}
              </div>
            </Link>
          )
        })}
      </Card>
    </div>
  )
}
