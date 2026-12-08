import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { useI18n, catName } from '../lib/i18n'
import { fmtMoney, daysInMonth } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { Bar, Card, SourceBadge } from '../components/ui'
import { MonthPicker } from '../components/MonthPicker'

export default function Dashboard() {
  const { summary, transactions, categories, household, accounts } = useData()
  const { t, lang } = useI18n()
  if (!summary) return null
  const m = (n: number) => fmtMoney(n, lang)
  const today = todayISO()
  const daysLeft = today.slice(0, 7) === summary.month.slice(0, 7) ? daysInMonth(summary.month) - Number(today.slice(8)) + 1 : 0
  const usedPct = summary.totalBudget > 0 ? (summary.spent / summary.totalBudget) * 100 : 0
  const recent = [...transactions].sort((a, b) => (a.txn_date < b.txn_date ? 1 : -1)).slice(0, 5)
  const catById = new Map(categories.map((c) => [c.id, c]))
  const accById = new Map(accounts.map((a) => [a.id, a]))

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="muted small">{household?.name} · CAD</div>
          <MonthPicker />
        </div>
      </header>

      <div className="hero">
        <div className="muted-inv small">{t('leftInBudget')}</div>
        <div className={`hero-num ${summary.leftInBudget < 0 ? 'neg' : ''}`}>{m(summary.leftInBudget)}</div>
        {daysLeft > 0 && <div className="hero-sub">{t('daysLeft', { n: daysLeft })} · {t('perDay', { x: m(summary.dailyAllowance) })}</div>}
        <Bar pct={usedPct} tone={usedPct > 100 ? 'over' : 'ok'} />
        <div className="hero-row small">
          <span>{t('spent')} {m(summary.spent)}</span>
          <span>{t('income')} {m(summary.income)}</span>
        </div>
      </div>

      {summary.reviewCount > 0 && (
        <Link to="/activity?filter=review" className="review-banner">
          <span>{t('needsReview', { n: summary.reviewCount })}</span><span className="strong">{t('review')} →</span>
        </Link>
      )}

      <Card>
        <h2>{t('budgetByCategory')}</h2>
        {summary.categories.length === 0 && <p className="muted">{t('noBudget')}</p>}
        {summary.categories.map((l) => (
          <div key={l.category.id} className="cat-line">
            <div className="row-between">
              <span className="strong">{catName(l.category, lang)}</span>
              <span className={l.over ? 'text-over' : 'muted'}>{m(l.spent)}{l.limit > 0 && ` / ${m(l.limit)}`}</span>
            </div>
            <Bar pct={l.pct} tone={l.over ? 'over' : l.warn ? 'warn' : 'ok'} />
          </div>
        ))}
      </Card>

      <Card>
        <div className="row-between"><h2>{t('creditAndDebts')}</h2><Link to="/credit" className="small strong">{t('seeAll')}</Link></div>
        <div className="stat-grid">
          <div><div className="muted small">{t('totalOwed')}</div><div className="stat">{m(summary.totalOwed)}</div></div>
          <div><div className="muted small">{t('dueThisMonth')}</div><div className="stat">{m(summary.totalDue)}</div></div>
          <div><div className="muted small">{t('interestThisMonth')}</div><div className="stat text-over">{m(summary.totalInterest)}</div></div>
          <div><div className="muted small">{t('cashAfterPayments')}</div><div className="stat">{m(summary.cashAfterPayments)}</div></div>
        </div>
      </Card>

      <Card>
        <div className="row-between"><h2>{t('recent')}</h2><Link to="/activity" className="small strong">{t('seeAll')}</Link></div>
        {recent.map((x) => (
          <div key={x.id} className="tx-row">
            <div className="grow">
              <div className="strong">{x.merchant || (x.to_account_id ? `→ ${accById.get(x.to_account_id)?.name ?? ''}` : catName(catById.get(x.category_id ?? ''), lang))}</div>
              <div className="muted small">{new Date(x.txn_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })} · {x.direction === 'transfer' ? t('debtPayment') : catName(catById.get(x.category_id ?? ''), lang)} <SourceBadge source={x.source} /></div>
            </div>
            <div className={`amt ${x.direction}`}>{x.direction === 'income' ? '+' : x.direction === 'expense' ? '−' : ''}{fmtMoney(x.amount, lang, x.currency)}</div>
          </div>
        ))}
      </Card>
    </div>
  )
}
