import type { Account, Budget, Category, Household, Member, NewAccount, Invite, JoinRequest, NewRecurring, NewTransaction, Recurring, Transaction } from './types'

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
  /** Recurring series. Returns null when the database table is not set up yet (migration 0002 not run). */
  recurring(): Promise<Recurring[] | null>
  addRecurring(r: NewRecurring): Promise<void>
  updateRecurring(id: string, patch: Partial<Recurring>): Promise<void>
  deleteRecurring(id: string): Promise<void>
  /** Owner only. null = invites not set up yet (migration 0003 not run). */
  invites(): Promise<Invite[] | null>
  createInvite(i: { role: 'member' | 'viewer'; email: string | null }): Promise<Invite>
  revokeInvite(id: string): Promise<void>
  joinRequests(): Promise<JoinRequest[] | null>
  decideJoin(id: string, approve: boolean): Promise<void>
  removeMember(userId: string): Promise<void>
  /** For a signed-in user without a family. Returns 'pending' or 'member'. */
  requestJoin(code: string, name: string, lang: 'en' | 'ru'): Promise<'pending' | 'member'>
  myJoinRequest(): Promise<JoinRequest | null>
}
