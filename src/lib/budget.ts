import { DEFAULT_FX, round2, daysInMonth } from './money'
import { isCredit } from './types'
import { txParts } from './split'
import type { Account, Budget, Category, Transaction } from './types'

/*
 * Budget rules (agreed 7 Dec 2026, "Option A"):
 *  - An expense counts in its category in the month of purchase, whichever account paid
 *    (chequing, credit card, line of credit or store financing).
 *  - A transfer (e.g. a payment from chequing to a credit card) is never spending:
 *    it only moves money and reduces the debt.
 *  - Interest and fees are expenses in a category of kind "interest".
 *  - A split expense (one bill, several categories) counts each part in its own category.
 */

const cad = (t: Transaction) => round2(t.amount * (t.fx_rate || 1))
const inMonth = (t: Transaction, month: string) => t.txn_date.slice(0, 7) === month.slice(0, 7)

export interface CategoryLine {
  category: Category
  spent: number
  limit: number
  pct: number      // 0..100+ (uncapped)
  over: boolean
  warn: boolean    // >= 80% and not over
}

export interface CreditLine {
  account: Account
  balance: number          // amount owed, account currency
  available: number | null
  utilisationPct: number | null
  plannedPayment: number   // this month's expected payment
  paidThisMonth: number
  remainingDue: number
  dueDate: string | null   // YYYY-MM-DD in the month
  interestThisMonth: number
  paymentsMade: number | null   // financing / loans
}

export interface MonthSummary {
  month: string
  income: number
  spent: number
  totalBudget: number
  leftInBudget: number
  dailyAllowance: number
  categories: CategoryLine[]
  credit: CreditLine[]
  totalOwed: number
  totalDue: number
  totalInterest: number
  totalAvailableCredit: number
  cashBalance: number          // chequing + savings + cash, CAD
  cashAfterPayments: number    // cash minus credit payments still due this month
  reviewCount: number
}

/** Balance of an account as of a date (inclusive). For credit kinds this is the amount owed. */
export function accountBalance(acc: Account, txns: Transaction[], asOf?: string): number {
  let bal = acc.opening_balance
  const sign = isCredit(acc.kind) ? -1 : 1 // money in reduces debt
  for (const t of txns) {
    if (asOf && t.txn_date > asOf) continue
    if (t.txn_date < acc.opening_date) continue
    if (t.account_id === acc.id) {
      if (t.direction === 'income') bal += sign * t.amount
      else bal -= sign * t.amount // expense or transfer out
    }
    if (t.direction === 'transfer' && t.to_account_id === acc.id) {
      bal += sign * t.amount
    }
  }
  return round2(bal)
}

function plannedPayment(acc: Account, balance: number): number {
  if (balance <= 0) return 0
  const p = acc.installment_amount ?? acc.min_payment ?? 0
  return round2(Math.min(p, balance))
}

export function summarizeMonth(input: {
  month: string            // YYYY-MM-01
  today: string            // YYYY-MM-DD
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
  transactions: Transaction[]
}): MonthSummary {
  const { month, today, accounts, categories, budgets, transactions } = input
  const monthTx = transactions.filter((t) => inMonth(t, month))
  const catById = new Map(categories.map((c) => [c.id, c]))

  let income = 0, spent = 0
  const spentByCat = new Map<string, number>()
  for (const t of monthTx) {
    if (t.direction === 'income') income += cad(t)
    if (t.direction === 'expense') {
      spent += cad(t)
      const parts = txParts(t)
      if (!parts.length) spentByCat.set('uncategorised', (spentByCat.get('uncategorised') ?? 0) + cad(t))
      for (const p of parts) spentByCat.set(p.category_id, (spentByCat.get(p.category_id) ?? 0) + p.amount * (t.fx_rate || 1))
    }
  }

  const monthBudgets = budgets.filter((b) => b.month === month)
  const limitByCat = new Map(monthBudgets.map((b) => [b.category_id, b.amount]))
  const totalBudget = round2(monthBudgets.reduce((s, b) => s + b.amount, 0))

  const categoryLines: CategoryLine[] = categories
    .filter((c) => c.kind !== 'income' && (!c.archived || (spentByCat.get(c.id) ?? 0) > 0)) // a hidden category still shows what was spent
    .map((c) => {
      const s = round2(spentByCat.get(c.id) ?? 0)
      const limit = limitByCat.get(c.id) ?? 0
      const pct = limit > 0 ? Math.round((s / limit) * 100) : s > 0 ? 100 : 0
      return { category: c, spent: s, limit, pct, over: limit > 0 ? s > limit : false, warn: limit > 0 && pct >= WARN_PCT && s <= limit }
    })
    .filter((l) => l.limit > 0 || l.spent > 0)
    .sort((a, b) => a.category.sort - b.category.sort)

  // ---- credit ----
  const credit: CreditLine[] = accounts.filter((a) => isCredit(a.kind) && !a.archived).map((a) => {
    const balance = accountBalance(a, transactions, today)
    const paidThisMonth = round2(monthTx
      .filter((t) => t.direction === 'transfer' && t.to_account_id === a.id)
      .reduce((s, t) => s + t.amount, 0))
    const startOfMonthBalance = accountBalance(a, transactions, addDays(month, -1))
    const planned = plannedPayment(a, Math.max(startOfMonthBalance, balance))
    const remainingDue = round2(Math.max(0, planned - paidThisMonth))
    const interestThisMonth = round2(monthTx
      .filter((t) => t.account_id === a.id && t.direction === 'expense')
      .reduce((s, t) => s + txParts(t).filter((p) => catById.get(p.category_id)?.kind === 'interest').reduce((x, p) => x + p.amount, 0), 0))
    let dueDate: string | null = null
    if (a.payment_day) {
      const d = Math.min(a.payment_day, daysInMonth(month))
      dueDate = month.slice(0, 8) + String(d).padStart(2, '0')
    }
    let paymentsMade: number | null = null
    if ((a.kind === 'financing' || a.kind === 'loan') && a.installments_total && a.installment_amount) {
      // payments made = total instalments minus those still needed to clear the balance
      paymentsMade = Math.max(0, a.installments_total - Math.ceil(balance / a.installment_amount))
    }
    return {
      account: a,
      balance,
      available: a.credit_limit != null ? round2(a.credit_limit - balance) : null,
      utilisationPct: a.credit_limit ? Math.round((balance / a.credit_limit) * 100) : null,
      plannedPayment: planned,
      paidThisMonth,
      remainingDue,
      dueDate,
      interestThisMonth,
      paymentsMade,
    }
  })

  const fx = (a: Account) => {
    // latest rate seen on this account's transactions, else the usual rate of its currency
    if (a.currency === 'CAD') return 1
    const t = transactions.filter((x) => x.account_id === a.id).sort((x, y) => (x.txn_date < y.txn_date ? 1 : -1))[0]
    return t?.fx_rate ?? DEFAULT_FX[a.currency] ?? 1
  }

  const totalOwed = round2(credit.reduce((s, c) => s + c.balance * fx(c.account), 0))
  const totalDue = round2(credit.reduce((s, c) => s + c.remainingDue * fx(c.account), 0))
  const totalInterest = round2(credit.reduce((s, c) => s + c.interestThisMonth * fx(c.account), 0))
  const totalAvailableCredit = round2(credit.reduce((s, c) => s + (c.available ?? 0) * fx(c.account), 0))

  const cashBalance = round2(accounts
    .filter((a) => !isCredit(a.kind) && !a.archived)
    .reduce((s, a) => s + accountBalance(a, transactions, today) * fx(a), 0))

  const leftInBudget = round2((totalBudget > 0 ? totalBudget : income) - spent)
  const daysLeft = today.slice(0, 7) === month.slice(0, 7) ? daysInMonth(month) - Number(today.slice(8, 10)) + 1 : 0

  return {
    month,
    income: round2(income),
    spent: round2(spent),
    totalBudget,
    leftInBudget,
    dailyAllowance: daysLeft > 0 ? round2(Math.max(0, leftInBudget) / daysLeft) : 0,
    categories: categoryLines,
    credit,
    totalOwed,
    totalDue,
    totalInterest,
    totalAvailableCredit,
    cashBalance,
    cashAfterPayments: round2(cashBalance - totalDue),
    reviewCount: transactions.filter((t) => t.status === 'review').length,
  }
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

/** A budget line turns amber from this share of its limit, red when over. */
export const WARN_PCT = 80
export type BudgetTone = 'ok' | 'warn' | 'over'
export function budgetTone(spent: number, limit: number): BudgetTone {
  if (limit <= 0) return 'ok'
  if (spent > limit + 0.004) return 'over'
  return (spent / limit) * 100 >= WARN_PCT ? 'warn' : 'ok'
}

/** Suggest a category from learned rules (case-insensitive substring of merchant). */
export function suggestCategory(merchant: string, rules: { pattern: string; category_id: string }[]): string | null {
  const m = merchant.toLowerCase()
  const hit = rules
    .filter((r) => m.includes(r.pattern.toLowerCase()))
    .sort((a, b) => b.pattern.length - a.pattern.length)[0]
  return hit?.category_id ?? null
}

export interface TrendPoint { month: string; income: number; spent: number }

/** Income and spending (CAD) for the n months ending with `month`, oldest first. Transfers are excluded. */
export function monthTrend(transactions: Transaction[], month: string, n = 6): TrendPoint[] {
  const out: TrendPoint[] = []
  const [y, m] = month.split('-').map(Number)
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
    let income = 0, spent = 0
    for (const t of transactions) {
      if (!inMonth(t, key)) continue
      if (t.direction === 'income') income += cad(t)
      else if (t.direction === 'expense') spent += cad(t)
    }
    out.push({ month: key, income: round2(income), spent: round2(spent) })
  }
  return out
}

/** First month that has any entry ('YYYY-MM-01'), or null when there are none. Months before it have no data. */
export function firstDataMonth(transactions: Pick<Transaction, 'txn_date'>[]): string | null {
  let min: string | null = null
  for (const t of transactions) if (!min || t.txn_date < min) min = t.txn_date
  return min ? `${min.slice(0, 7)}-01` : null
}

/** The biggest `top` parts as they are, the rest added up into one "Other" part. */
export function topAndOther<T extends { value: number }>(items: T[], top: number, other: (sum: number, rest: T[]) => T): T[] {
  const sorted = [...items].filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
  if (sorted.length <= top + 1) return sorted
  const restItems = sorted.slice(top)
  const rest = restItems.reduce((s, x) => s + x.value, 0)
  return [...sorted.slice(0, top), other(rest, restItems)]
}
