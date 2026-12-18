export type Currency = 'CAD' | 'USD' | 'UAH'
export type Lang = 'en' | 'ru'

export type AccountKind =
  | 'chequing' | 'savings' | 'cash'
  | 'credit_card' | 'line_of_credit' | 'loan' | 'financing'

export const CREDIT_KINDS: AccountKind[] = ['credit_card', 'line_of_credit', 'loan', 'financing']
export const isCredit = (k: AccountKind) => CREDIT_KINDS.includes(k)

export interface Member {
  user_id: string
  display_name: string
  role: 'owner' | 'member' | 'viewer'
  language: Lang
}

export interface Household {
  id: string
  name: string
  base_currency: Currency
  inbound_email_token: string
}

export interface Account {
  id: string
  name: string
  kind: AccountKind
  institution: string | null
  last4: string | null
  currency: Currency
  owner_user_id: string | null
  opening_balance: number
  opening_date: string
  credit_limit: number | null
  interest_rate: number | null
  payment_day: number | null
  min_payment: number | null
  installment_amount: number | null
  installments_total: number | null
  promo_end_date: string | null
  archived: boolean
}

export interface Category {
  id: string
  name_en: string
  name_ru: string
  kind: 'expense' | 'income' | 'interest'
  sort: number
  archived: boolean
  /** Colour like '#10B981'; null = automatic. */
  color?: string | null
  /** Emoji; null = automatic. Needs migration 0005. */
  icon?: string | null
  /** Picture in storage (bucket category-images). Needs migration 0005. */
  image_path?: string | null
  /** Filled by the store when loading: a URL to show image_path. */
  image_url?: string | null
}
export type NewCategory = Omit<Category, 'id' | 'image_url'>

export interface Budget {
  id?: string
  category_id: string
  month: string // YYYY-MM-01
  amount: number
}

/** One part of a split expense: this much of the amount goes to this category. */
export interface TxSplit { category_id: string; amount: number }

export type Direction = 'expense' | 'income' | 'transfer'
export type Source = 'manual' | 'cibc_email' | 'receipt' | 'pdf' | 'csv'

export interface Transaction {
  id: string
  account_id: string
  direction: Direction
  to_account_id: string | null
  category_id: string | null
  member_user_id: string | null
  txn_date: string // YYYY-MM-DD
  amount: number
  currency: Currency
  fx_rate: number
  merchant: string | null
  note: string | null
  source: Source
  status: 'confirmed' | 'review'
  /** Set when one bill is split across categories (2+ parts adding up to amount).
   *  category_id then holds the biggest part. Needs migration 0007. */
  splits?: TxSplit[] | null
  /** Bank reference for imported rows (alert or statement line), unique per household: stops double imports. */
  external_ref?: string | null
}

export type NewTransaction = Omit<Transaction, 'id'>
export type NewAccount = Omit<Account, 'id' | 'archived'>

export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'

export interface Recurring {
  id: string
  name: string
  direction: Direction
  account_id: string
  to_account_id: string | null
  category_id: string | null
  amount: number
  currency: Currency
  frequency: Frequency
  start_date: string // YYYY-MM-DD
  next_date: string  // YYYY-MM-DD
  active: boolean
}
export type NewRecurring = Omit<Recurring, 'id'>

/** A savings goal: a vacation, an emergency fund... Needs migration 0009. */
export interface Goal {
  id: string
  name: string
  icon: string | null       // emoji
  color: string | null
  target_amount: number
  /** Money put aside so far (used when no account is linked). */
  saved_amount: number
  /** Optional savings account: its balance is the progress. */
  account_id: string | null
  target_date: string | null // YYYY-MM-DD
  archived: boolean
  sort: number
}
export type NewGoal = Omit<Goal, 'id'>

export interface Invite {
  id: string
  code: string
  email: string | null
  role: 'member' | 'viewer'
  expires_at: string
  created_at: string
}

export interface JoinRequest {
  id: string
  user_id: string
  email: string | null
  display_name: string
  role: 'member' | 'viewer'
  status: 'pending' | 'approved' | 'declined'
  created_at: string
}

export interface ReceiptItem { name: string; quantity: number | null; unit_price: number | null; total: number | null; /** English category name the AI picked for this line. */ category?: string | null }

/** What a scan reads off a receipt or invoice. Every field may be missing; the user checks it before saving. */
export interface ScanResult {
  doc_type: 'receipt' | 'invoice' | 'other'
  merchant: string | null
  address: string | null
  purchase_date: string | null // YYYY-MM-DD
  purchase_time: string | null // HH:MM
  currency: Currency | null
  subtotal: number | null
  tax: number | null
  total: number | null
  payment_method: string | null
  card_last4: string | null
  items: ReceiptItem[]
  category_hint: string | null // English category name
  language: string | null
}

export interface Receipt extends Omit<ScanResult, 'category_hint' | 'currency'> {
  id: string
  transaction_id: string | null
  file_path: string
  file_type: string
  currency: Currency
  category_id: string | null
  note: string | null
  created_at: string
}
export type NewReceipt = Omit<Receipt, 'id' | 'created_at'>
