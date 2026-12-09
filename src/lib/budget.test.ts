import { describe, it, expect } from 'vitest'
import { accountBalance, summarizeMonth, suggestCategory } from './budget'
import type { Account, Category, Transaction } from './types'

const acc = (o: Partial<Account> & Pick<Account, 'id' | 'kind'>): Account => ({
  name: o.id, institution: 'CIBC', last4: null, currency: 'CAD', owner_user_id: null,
  opening_balance: 0, opening_date: '2026-01-01', credit_limit: null, interest_rate: null,
  payment_day: null, min_payment: null, installment_amount: null, installments_total: null,
  promo_end_date: null, archived: false, ...o,
})
let n = 0
const tx = (o: Partial<Transaction> & Pick<Transaction, 'account_id' | 'direction' | 'amount' | 'txn_date'>): Transaction => ({
  id: 't' + ++n, to_account_id: null, category_id: null, member_user_id: null, currency: 'CAD', fx_rate: 1,
  merchant: null, note: null, source: 'manual', status: 'confirmed', ...o,
})
const cats: Category[] = [
  { id: 'groc', name_en: 'Groceries', name_ru: 'Продукты', kind: 'expense', sort: 1, archived: false },
  { id: 'home', name_en: 'Household', name_ru: 'Дом', kind: 'expense', sort: 2, archived: false },
  { id: 'int', name_en: 'Interest and fees', name_ru: 'Проценты', kind: 'interest', sort: 3, archived: false },
  { id: 'sal', name_en: 'Salary', name_ru: 'Зарплата', kind: 'income', sort: 4, archived: false },
]

const chq = acc({ id: 'chq', kind: 'chequing', opening_balance: 1000 })
const visa = acc({ id: 'visa', kind: 'credit_card', credit_limit: 5000, min_payment: 40, payment_day: 21 })
const fridge = acc({ id: 'fridge', kind: 'financing', opening_balance: 0, installment_amount: 75, installments_total: 36, payment_day: 28 })

describe('Option A: credit purchases count when bought, payments are not spending', () => {
  const txns = [
    tx({ account_id: 'chq', direction: 'income', amount: 4000, txn_date: '2026-12-05', category_id: 'sal' }),
    tx({ account_id: 'visa', direction: 'expense', amount: 200, txn_date: '2026-12-06', category_id: 'groc' }),
    tx({ account_id: 'fridge', direction: 'expense', amount: 2700, txn_date: '2026-12-10', category_id: 'home' }),
    tx({ account_id: 'chq', direction: 'transfer', to_account_id: 'visa', amount: 150, txn_date: '2026-12-15' }),
    tx({ account_id: 'visa', direction: 'expense', amount: 12.5, txn_date: '2026-12-18', category_id: 'int' }),
  ]
  const s = summarizeMonth({
    month: '2026-12-01', today: '2026-12-20', accounts: [chq, visa, fridge], categories: cats,
    budgets: [{ category_id: 'groc', month: '2026-12-01', amount: 800 }, { category_id: 'home', month: '2026-12-01', amount: 500 }],
    transactions: txns,
  })

  it('counts the financed fridge in Household in the month of purchase', () => {
    const home = s.categories.find((c) => c.category.id === 'home')!
    expect(home.spent).toBe(2700)
    expect(home.over).toBe(true)
  })
  it('does not count the credit card payment as spending', () => {
    expect(s.spent).toBe(200 + 2700 + 12.5)
  })
  it('tracks interest separately', () => {
    expect(s.totalInterest).toBe(12.5)
  })
  it('computes amounts owed', () => {
    expect(accountBalance(visa, txns)).toBe(200 - 150 + 12.5)
    expect(accountBalance(fridge, txns)).toBe(2700)
    expect(s.totalOwed).toBe(62.5 + 2700)
  })
  it('computes available credit and utilisation', () => {
    const v = s.credit.find((c) => c.account.id === 'visa')!
    expect(v.available).toBe(5000 - 62.5)
    expect(v.utilisationPct).toBe(1)
  })
  it('treats a payment that covers the minimum as nothing left due', () => {
    const v = s.credit.find((c) => c.account.id === 'visa')!
    expect(v.remainingDue).toBe(0)
    const f = s.credit.find((c) => c.account.id === 'fridge')!
    expect(f.remainingDue).toBe(75)
    expect(f.dueDate).toBe('2026-12-28')
    expect(s.totalDue).toBe(75)
  })
  it('cash balance reflects income, spending from chequing and payments', () => {
    expect(s.cashBalance).toBe(1000 + 4000 - 150)
    expect(s.cashAfterPayments).toBe(4850 - 75)
  })
  it('left in budget = total budget - spent', () => {
    expect(s.totalBudget).toBe(1300)
    expect(s.leftInBudget).toBe(1300 - 2912.5)
    expect(s.dailyAllowance).toBe(0)
  })
})

describe('currencies', () => {
  it('converts USD spending to CAD with the stored rate', () => {
    const usd = acc({ id: 'usd', kind: 'chequing', currency: 'USD' })
    const s = summarizeMonth({
      month: '2026-12-01', today: '2026-12-02', accounts: [usd], categories: cats, budgets: [],
      transactions: [tx({ account_id: 'usd', direction: 'expense', amount: 100, fx_rate: 1.39, currency: 'USD', txn_date: '2026-12-01', category_id: 'groc' })],
    })
    expect(s.spent).toBe(139)
  })
})

describe('suggestCategory', () => {
  it('prefers the longest matching rule', () => {
    const rules = [{ pattern: 'costco', category_id: 'groc' }, { pattern: 'costco gas', category_id: 'fuel' }]
    expect(suggestCategory('COSTCO GAS #548', rules)).toBe('fuel')
    expect(suggestCategory('Costco Wholesale', rules)).toBe('groc')
    expect(suggestCategory('Sobeys', rules)).toBeNull()
  })
})

describe('split expenses', () => {
  it('counts each part in its own category; totals and balance use the full bill', () => {
    const txns = [
      tx({ account_id: 'visa', direction: 'expense', amount: 95, txn_date: '2026-12-06', category_id: 'groc',
        splits: [{ category_id: 'groc', amount: 60 }, { category_id: 'home', amount: 30 }, { category_id: 'int', amount: 5 }] }),
    ]
    const s = summarizeMonth({ month: '2026-12-01', today: '2026-12-20', accounts: [visa], categories: cats, budgets: [], transactions: txns })
    expect(s.spent).toBe(95)
    expect(s.categories.find((l) => l.category.id === 'groc')?.spent).toBe(60)
    expect(s.categories.find((l) => l.category.id === 'home')?.spent).toBe(30)
    expect(s.credit[0].interestThisMonth).toBe(5)
    expect(s.credit[0].balance).toBe(95)
  })
})
