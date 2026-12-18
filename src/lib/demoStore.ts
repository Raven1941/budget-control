import type { DataStore, Rule } from './store'
import type { Goal, Account, Budget, Category, Household, Invite, JoinRequest, Member, Receipt, Recurring, Transaction } from './types'
import { firstOnOrAfter } from './recurring'
import { monthStart, toISODate, addMonths } from './money'

/* Demo data kept in the browser (localStorage) so the app can be tried before Supabase is connected. */

const KEY = 'family-budget-demo-v1'
interface DB { household: Household; members: Member[]; accounts: Account[]; categories: Category[]; budgets: Budget[]; transactions: Transaction[]; rules: Rule[]; recurring?: Recurring[]; invites?: Invite[]; requests?: JoinRequest[]; receipts?: Receipt[]; goals?: Goal[] }

const uid = () => crypto.randomUUID()

function seed(): DB {
  const today = new Date()
  const m = monthStart(today)
  const d = (day: number) => m.slice(0, 8) + String(Math.min(day, today.getDate())).padStart(2, '0')
  const prev = addMonths(m, -1)
  const cat = (id: string, en: string, ru: string, kind: Category['kind'], sort: number): Category => ({ id, name_en: en, name_ru: ru, kind, sort, archived: false })
  const categories = [
    cat('housing', 'Housing', 'Жильё', 'expense', 10),
    cat('utilities', 'Utilities', 'Коммунальные', 'expense', 20),
    cat('groceries', 'Groceries', 'Продукты', 'expense', 30),
    cat('transport', 'Transport and fuel', 'Транспорт и топливо', 'expense', 40),
    cat('kids', 'Kids and school', 'Дети и школа', 'expense', 50),
    cat('health', 'Health and pharmacy', 'Здоровье и аптека', 'expense', 60),
    cat('eating', 'Eating out', 'Кафе и рестораны', 'expense', 70),
    cat('household', 'Household', 'Дом', 'expense', 80),
    cat('other', 'Other', 'Прочее', 'expense', 190),
    cat('interest', 'Interest and fees', 'Проценты и комиссии', 'interest', 200),
    cat('salary', 'Salary', 'Зарплата', 'income', 300),
    cat('otherinc', 'Other income', 'Прочий доход', 'income', 310),
  ]
  const base = { institution: 'CIBC', currency: 'CAD' as const, owner_user_id: 'me', opening_date: prev, credit_limit: null, interest_rate: null, payment_day: null, min_payment: null, installment_amount: null, installments_total: null, promo_end_date: null, archived: false }
  const accounts: Account[] = [
    { ...base, id: 'chq', name: 'CIBC chequing', kind: 'chequing', last4: '5678', opening_balance: 2400 },
    { ...base, id: 'sav', name: 'CIBC savings', kind: 'savings', last4: '9012', opening_balance: 3100 },
    { ...base, id: 'visa', name: 'CIBC Visa', kind: 'credit_card', last4: '1234', opening_balance: 1100, credit_limit: 5000, interest_rate: 20.99, payment_day: 21, min_payment: 40 },
    { ...base, id: 'loc', name: 'CIBC line of credit', kind: 'line_of_credit', last4: null, opening_balance: 6450, credit_limit: 15000, interest_rate: 9.45, payment_day: 15, min_payment: 250 },
    { ...base, id: 'fridge', name: 'Refrigerator financing', kind: 'financing', institution: 'Store', last4: null, owner_user_id: 'partner', opening_balance: 1875, installment_amount: 75, installments_total: 36, payment_day: 28, interest_rate: 0, promo_end_date: addMonths(m, 24) },
  ]
  const t = (o: Partial<Transaction> & Pick<Transaction, 'account_id' | 'direction' | 'amount' | 'txn_date'>): Transaction => ({
    id: uid(), to_account_id: null, category_id: null, member_user_id: 'me', currency: 'CAD', fx_rate: 1, merchant: null, note: null, source: 'manual', status: 'confirmed', ...o,
  })
  const transactions: Transaction[] = [
    t({ account_id: 'chq', direction: 'transfer', to_account_id: 'loc', amount: 250, txn_date: d(1), merchant: 'Line of credit payment', source: 'cibc_email' }),
    t({ account_id: 'chq', direction: 'expense', amount: 1950, txn_date: d(1), category_id: 'housing', merchant: 'Rent – December', source: 'cibc_email' }),
    t({ account_id: 'visa', direction: 'expense', amount: 120, txn_date: d(3), category_id: 'kids', merchant: 'Kids hockey fee' }),
    t({ account_id: 'chq', direction: 'expense', amount: 188.4, txn_date: d(4), category_id: 'utilities', merchant: 'Nova Scotia Power', source: 'pdf', member_user_id: 'partner' }),
    t({ account_id: 'chq', direction: 'income', amount: 4225, txn_date: d(5), category_id: 'salary', merchant: 'Payroll deposit', source: 'cibc_email' }),
    t({ account_id: 'visa', direction: 'expense', amount: 54.99, txn_date: d(6), category_id: 'household', merchant: 'Canadian Tire', source: 'receipt', member_user_id: 'partner' }),
    t({ account_id: 'visa', direction: 'expense', amount: 38.45, txn_date: d(6), category_id: 'health', merchant: 'Shoppers Drug Mart', source: 'receipt', status: 'review', member_user_id: 'partner' }),
    t({ account_id: 'visa', direction: 'expense', amount: 96.32, txn_date: d(7), category_id: 'groceries', merchant: 'Sobeys', source: 'cibc_email' }),
    t({ account_id: 'visa', direction: 'expense', amount: 214.67, txn_date: d(7), category_id: 'groceries', merchant: 'Costco Wholesale', source: 'receipt',
      splits: [{ category_id: 'groceries', amount: 146.2 }, { category_id: 'household', amount: 49.98 }, { category_id: 'health', amount: 18.49 }] }),
    t({ account_id: 'visa', direction: 'expense', amount: 72.1, txn_date: d(7), category_id: 'transport', merchant: 'Irving Oil', source: 'cibc_email', status: 'review', member_user_id: 'partner' }),
    t({ account_id: 'loc', direction: 'expense', amount: 51.2, txn_date: d(7), category_id: 'interest', merchant: 'Line of credit interest', source: 'cibc_email' }),
  ]
  const budgets: Budget[] = [
    ['housing', 2000], ['utilities', 400], ['groceries', 900], ['transport', 350], ['kids', 400], ['health', 200], ['eating', 250], ['household', 300], ['interest', 80],
  ].map(([c, a]) => ({ id: uid(), category_id: c as string, month: m, amount: a as number }))
  return {
    household: { id: 'demo', name: 'Our family', base_currency: 'CAD', inbound_email_token: 'demo' },
    members: [
      { user_id: 'me', display_name: 'Yevhenii', role: 'owner', language: 'en' },
      { user_id: 'partner', display_name: 'Partner', role: 'member', language: 'en' },
    ],
    accounts, categories, budgets, transactions, recurring: demoRecurring(m),
    invites: [],
    requests: [{ id: 'req1', user_id: 'grandma', email: 'grandma@example.com', display_name: 'Grandma', role: 'viewer', status: 'pending', created_at: new Date().toISOString() }],
    rules: [{ pattern: 'costco', category_id: 'groceries' }, { pattern: 'sobeys', category_id: 'groceries' }, { pattern: 'irving', category_id: 'transport' }],
  }
}

function demoRecurring(m: string): Recurring[] {
  const today = toISODate(new Date())
  const r = (id: string, name: string, o: Partial<Recurring> & Pick<Recurring, 'amount' | 'start_date'>): Recurring => {
    const x: Recurring = { id, name, direction: 'expense', account_id: 'chq', to_account_id: null, category_id: null, currency: 'CAD', frequency: 'monthly', next_date: o.start_date, active: true, ...o }
    return { ...x, next_date: firstOnOrAfter(x.start_date, x.frequency, today) }
  }
  const prev = addMonths(m, -1)
  return [
    r('rent', 'Rent', { amount: 1950, start_date: addMonths(m, 1), category_id: 'housing' }),
    r('power', 'Nova Scotia Power', { amount: 190, start_date: prev.slice(0, 8) + '18', category_id: 'utilities' }),
    r('phone', 'Bell mobile', { amount: 85, start_date: prev.slice(0, 8) + '12', category_id: 'utilities', account_id: 'visa' }),
    r('netflix', 'Netflix', { amount: 18.99, start_date: prev.slice(0, 8) + '22', category_id: 'other', account_id: 'visa' }),
    r('pay', 'Payroll deposit', { amount: 2112.5, direction: 'income', frequency: 'biweekly', start_date: m.slice(0, 8) + '05', category_id: 'salary' }),
  ]
}

function demoGoals(): Goal[] {
  const y = new Date().getFullYear()
  return [
    { id: 'g-emergency', name: 'Emergency fund', icon: '🛟', color: '#0EA5A4', target_amount: 6000, saved_amount: 2350, account_id: null, target_date: `${y + 1}-06-30`, archived: false, sort: 1 },
    { id: 'g-trip', name: 'Summer trip', icon: '✈️', color: '#6366F1', target_amount: 3000, saved_amount: 900, account_id: null, target_date: `${y + 1}-07-01`, archived: false, sort: 2 },
  ]
}

function load(): DB {
  const raw = localStorage.getItem(KEY)
  if (raw) return JSON.parse(raw) as DB
  const db = seed(); save(db); return db
}
function save(db: DB) { localStorage.setItem(KEY, JSON.stringify(db)) }
const mut = (fn: (db: DB) => void) => { const db = load(); fn(db); save(db); return Promise.resolve() }

const demoFiles = new Map<string, string>()

export function resetDemo() { localStorage.removeItem(KEY) }

export const demoStore: DataStore = {
  mode: 'demo',
  household: async () => load().household,
  members: async () => load().members,
  me: async () => load().members[0],
  accounts: async () => load().accounts,
  addAccount: (a) => mut((db) => { db.accounts.push({ ...a, id: a.id ?? uid(), archived: false }) }),
  deleteAccount: async (id) => {
    if (load().transactions.some((x) => x.account_id === id || x.to_account_id === id)) throw new Error('has_transactions')
    await mut((db) => { db.accounts = db.accounts.filter((a) => a.id !== id); db.recurring = (db.recurring ?? []).filter((r) => r.account_id !== id && r.to_account_id !== id) })
  },
  updateAccount: (id, p) => mut((db) => { db.accounts = db.accounts.map((a) => (a.id === id ? { ...a, ...p } : a)) }),
  categories: async () => load().categories.map((c) => ({ ...c, image_url: c.image_path ? demoFiles.get(c.image_path) ?? localStorage.getItem('demo-file-' + c.image_path) : null })),
  addCategory: async (c) => { const id = c.id ?? uid(); await mut((db) => { db.categories.push({ ...c, id }) }); return id },
  updateCategory: async (id, p) => { await mut((db) => { db.categories = db.categories.map((c) => (c.id === id ? { ...c, ...p } : c)) }) },
  uploadCategoryImage: async (file) => {
    const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file) })
    const id = uid(); demoFiles.set(id, url)
    try { localStorage.setItem('demo-file-' + id, url) } catch { /* keep in memory */ }
    return id
  },
  budgets: async () => load().budgets,
  setBudget: (b) => mut((db) => {
    const i = db.budgets.findIndex((x) => x.category_id === b.category_id && x.month === b.month)
    if (i >= 0) db.budgets[i] = { ...db.budgets[i], amount: b.amount }; else db.budgets.push({ ...b, id: uid() })
  }),
  transactions: async () => load().transactions,
  addTransaction: (t) => mut((db) => { const id = t.id ?? uid(); if (!db.transactions.some((x) => x.id === id)) db.transactions.push({ ...t, id }) }),
  updateTransaction: (id, p) => mut((db) => { db.transactions = db.transactions.map((t) => (t.id === id ? { ...t, ...p } : t)) }),
  deleteTransaction: (id) => mut((db) => { db.transactions = db.transactions.filter((t) => t.id !== id) }),
  rules: async () => load().rules,
  addRule: (r) => mut((db) => { db.rules = [...db.rules.filter((x) => x.pattern !== r.pattern), r] }),
  deleteRule: (pattern) => mut((db) => { db.rules = db.rules.filter((x) => x.pattern !== pattern) }),
  goals: async () => load().goals ?? demoGoals(),
  addGoal: (g) => mut((db) => { db.goals = [...(db.goals ?? demoGoals()), { ...g, id: g.id ?? uid() }] }),
  updateGoal: (id, p) => mut((db) => { db.goals = (db.goals ?? demoGoals()).map((g) => (g.id === id ? { ...g, ...p } : g)) }),
  deleteGoal: (id) => mut((db) => { db.goals = (db.goals ?? demoGoals()).filter((g) => g.id !== id) }),
  setLanguage: (lang) => mut((db) => { db.members[0].language = lang }),
  recurring: async () => load().recurring ?? [],
  addRecurring: (x) => mut((db) => { db.recurring = [...(db.recurring ?? []), { ...x, id: x.id ?? uid() }] }),
  updateRecurring: (id, p) => mut((db) => { db.recurring = (db.recurring ?? []).map((x) => (x.id === id ? { ...x, ...p } : x)) }),
  invites: async () => load().invites ?? [],
  createInvite: async (i) => {
    const inv: Invite = { id: uid(), code: Math.random().toString(16).slice(2, 10).toUpperCase(), email: i.email, role: i.role, expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), created_at: new Date().toISOString() }
    await mut((db) => { db.invites = [inv, ...(db.invites ?? [])] })
    return inv
  },
  revokeInvite: (id) => mut((db) => { db.invites = (db.invites ?? []).filter((x) => x.id !== id) }),
  joinRequests: async () => (load().requests ?? []).filter((r) => r.status === 'pending'),
  decideJoin: (id, approve) => mut((db) => {
    const r = (db.requests ?? []).find((x) => x.id === id)
    if (!r) return
    r.status = approve ? 'approved' : 'declined'
    if (approve) db.members.push({ user_id: r.user_id, display_name: r.display_name, role: r.role, language: 'en' })
  }),
  removeMember: (userId) => mut((db) => { db.members = db.members.filter((m) => m.user_id !== userId || m.role === 'owner') }),
  requestJoin: async () => 'member',
  myJoinRequest: async () => null,
  receipts: async () => load().receipts ?? [],
  uploadReceiptFile: async (file) => {
    // demo: keep the (already shrunk) file as a data URL in this browser
    const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file) })
    const id = uid(); demoFiles.set(id, url)
    try { localStorage.setItem('demo-file-' + id, url) } catch { /* storage full: keep in memory */ }
    return id
  },
  receiptFileUrl: async (path) => demoFiles.get(path) ?? localStorage.getItem('demo-file-' + path) ?? '',
  addReceipt: async (x) => { const id = x.id ?? uid(); await mut((db) => { db.receipts = [{ ...x, id, created_at: new Date().toISOString() }, ...(db.receipts ?? [])] }); return id },
  updateReceipt: (id, p) => mut((db) => { db.receipts = (db.receipts ?? []).map((x) => (x.id === id ? { ...x, ...p } : x)) }),
  deleteReceipt: (x) => mut((db) => { db.receipts = (db.receipts ?? []).filter((y) => y.id !== x.id); localStorage.removeItem('demo-file-' + x.file_path) }),
  addTransactionReturningId: async (t) => { const id = t.id ?? uid(); await mut((db) => { db.transactions.push({ ...t, id }) }); return id },
  scanReceipt: async () => {
    await new Promise((r) => setTimeout(r, 1200))
    return {
      doc_type: 'receipt', merchant: 'Sobeys', address: '1595 Bedford Hwy, Bedford NS', purchase_date: toISODate(new Date()), purchase_time: '14:32',
      currency: 'CAD', subtotal: 28.35, tax: 1.80, total: 30.15, payment_method: 'visa', card_last4: '1234', category_hint: 'Groceries', language: 'en',
      items: [{ name: '2% Milk 4L', quantity: 1, unit_price: 6.49, total: 6.49, category: 'Groceries' }, { name: 'Bananas 1.2 kg', quantity: null, unit_price: null, total: 1.89, category: 'Groceries' },
        { name: 'Cheerios', quantity: 2, unit_price: 3.99, total: 7.98, category: 'Groceries' }, { name: 'Tide Pods 42ct', quantity: 1, unit_price: 11.99, total: 11.99, category: 'Household' }],
    }
  },
  deleteRecurring: (id) => mut((db) => { db.recurring = (db.recurring ?? []).filter((x) => x.id !== id) }),
}

export const todayISO = () => toISODate(new Date())
