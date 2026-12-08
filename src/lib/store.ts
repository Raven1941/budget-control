import type { Account, Budget, Category, Household, Member, NewAccount, NewTransaction, Transaction } from './types'

export interface Rule { pattern: string; category_id: string }

/** Everything the screens need. Two implementations: Supabase (real) and local demo. */
export interface DataStore {
  mode: 'supabase' | 'demo'
  household(): Promise<Household | null>
  members(): Promise<Member[]>
  me(): Promise<Member | null>
  accounts(): Promise<Account[]>
  addAccount(a: NewAccount): Promise<void>
  updateAccount(id: string, patch: Partial<Account>): Promise<void>
  categories(): Promise<Category[]>
  budgets(): Promise<Budget[]>
  setBudget(b: Budget): Promise<void>
  transactions(): Promise<Transaction[]>
  addTransaction(t: NewTransaction): Promise<void>
  updateTransaction(id: string, patch: Partial<Transaction>): Promise<void>
  deleteTransaction(id: string): Promise<void>
  rules(): Promise<Rule[]>
  addRule(r: Rule): Promise<void>
  setLanguage(lang: 'en' | 'ru'): Promise<void>
}
