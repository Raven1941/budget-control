import type { SyncApi } from './offline'
import type { Goal, NewGoal, Account, Budget, Category, NewCategory, Household, Member, NewAccount, Invite, JoinRequest, NewReceipt, ScanResult, NewRecurring, Receipt, NewTransaction, Recurring, Transaction } from './types'

export interface Rule { pattern: string; category_id: string }

export interface PushPrefs { bills: boolean; billDays: number; budgets: boolean; large: boolean; largeAmount: number }
/** Server push (Supabase only). Errors: 'needs_migration_9', 'not_deployed'. */
export interface PushApi {
  /** The server's public push key; made on first use. */
  publicKey(): Promise<string>
  save(sub: PushSubscriptionJSON, prefs: PushPrefs, lang: 'en' | 'ru'): Promise<void>
  savePrefs(prefs: PushPrefs, lang: 'en' | 'ru'): Promise<void>
  remove(endpoint: string): Promise<void>
  test(): Promise<{ sent: number; phones: number }>
}

/** Everything the screens need. Two implementations: Supabase (real) and local demo. */
export interface DataStore {
  mode: 'supabase' | 'demo'
  /** Present when the offline layer is on (Supabase mode). */
  sync?: SyncApi
  /** Present in Supabase mode. */
  push?: PushApi
  household(): Promise<Household | null>
  members(): Promise<Member[]>
  me(): Promise<Member | null>
  accounts(): Promise<Account[]>
  addAccount(a: NewAccount & { id?: string }): Promise<void>
  updateAccount(id: string, patch: Partial<Account>): Promise<void>
  /** Throws Error('has_transactions') if any transaction uses the account. */
  deleteAccount(id: string): Promise<void>
  categories(): Promise<Category[]>
  addCategory(c: NewCategory & { id?: string }): Promise<string>
  /** Throws Error('needs_migration_5') when icon/picture columns are missing. */
  updateCategory(id: string, patch: Partial<NewCategory>): Promise<void>
  /** Upload a small square picture; returns its storage path. */
  uploadCategoryImage(file: Blob): Promise<string>
  budgets(): Promise<Budget[]>
  setBudget(b: Budget): Promise<void>
  transactions(): Promise<Transaction[]>
  /** Pass `id` (made on the phone) so a repeated send can never create a second row. */
  addTransaction(t: NewTransaction & { id?: string }): Promise<void>
  updateTransaction(id: string, patch: Partial<Transaction>): Promise<void>
  deleteTransaction(id: string): Promise<void>
  rules(): Promise<Rule[]>
  addRule(r: Rule): Promise<void>
  deleteRule(pattern: string): Promise<void>
  /** Savings goals. null = not set up yet (migration 0009 not run). */
  goals(): Promise<Goal[] | null>
  addGoal(g: NewGoal & { id?: string }): Promise<void>
  updateGoal(id: string, patch: Partial<Goal>): Promise<void>
  deleteGoal(id: string): Promise<void>
  setLanguage(lang: 'en' | 'ru'): Promise<void>
  /** Recurring series. Returns null when the database table is not set up yet (migration 0002 not run). */
  recurring(): Promise<Recurring[] | null>
  addRecurring(r: NewRecurring & { id?: string }): Promise<void>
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
  /** null = receipts not set up yet (migration 0004 not run). */
  receipts(): Promise<Receipt[] | null>
  uploadReceiptFile(file: Blob, type: string): Promise<string>
  receiptFileUrl(path: string): Promise<string>
  addReceipt(r: NewReceipt & { id?: string }): Promise<string>
  updateReceipt(id: string, patch: Partial<Receipt>): Promise<void>
  deleteReceipt(r: Receipt): Promise<void>
  /** Returns the id of the new transaction. */
  addTransactionReturningId(t: NewTransaction & { id?: string }): Promise<string>
  /** Read an uploaded receipt with AI. Throws Error('no_key' | 'quota' | 'not_deployed' | ...). */
  scanReceipt(path: string, categories: string[]): Promise<ScanResult>
}
