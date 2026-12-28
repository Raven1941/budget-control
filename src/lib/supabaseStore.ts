import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { DataStore, PushApi, PushPrefs } from './store'
import { normalizeScan } from './receipts'
import { normSplits } from './split'
import type { Goal, Account, Budget, Category, Household, Invite, JoinRequest, Member, Receipt, Recurring, Transaction } from './types'

// The project URL and the publishable (anon) key are public by design: they ship to every browser,
// and Row Level Security in the database protects the data. They are kept here as defaults so the
// app works even if hosting environment variables are missing. Never put a secret / service_role key here.
const DEFAULT_URL = 'https://kyhgoiitmeslslqoiqnv.supabase.co'
const DEFAULT_ANON = 'sb_publishable_Wqo6BpaH0q8ZZiwjjv7cLA_j1l55dyn'
const env = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
// Set VITE_DEMO=1 to force demo mode (sample data in this browser only).
const demo = env(import.meta.env.VITE_DEMO) === '1'
const url = demo ? undefined : env(import.meta.env.VITE_SUPABASE_URL) ?? DEFAULT_URL
const anon = demo ? undefined : env(import.meta.env.VITE_SUPABASE_ANON_KEY) ?? DEFAULT_ANON
export const supabaseHost = url ? new URL(url).host : null

export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null

// Errors that mean a migration has not been run yet
const SCAN_FUNCTIONS = [import.meta.env.VITE_SCAN_FUNCTION || 'scan-receipt', 'hyper-function']
const MISSING = /does not exist|schema cache|relation|column/i

// Insert with the id made on the phone; if that id is already there (a repeated send), do nothing.
const ONCE = { onConflict: 'id', ignoreDuplicates: true } as const

const num = (v: unknown) => (v == null ? null : Number(v))

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

/** Transaction row to write: `splits` is only sent when the caller set it, so plain expenses still save before migration 0007. */
function txRow<T extends { splits?: unknown }>(t: T): T {
  const r = { ...t }
  if (r.splits === undefined) delete r.splits
  return r
}
/** Like ok(), but a missing `splits` column means migration 0007 has not been run. */
function txOk<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error && /splits/i.test(r.error.message) && MISSING.test(r.error.message)) throw new Error('needs_migration_7')
  return ok(r)
}

/** Like ok(), but a missing goals table means migration 0009 has not been run. */
function goalOk<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error && MISSING.test(r.error.message)) throw new Error('needs_migration_9')
  return ok(r)
}

/** Join a family from an invite (no sign-in yet): creates the account with this password and sends the join request.
 *  Throws Error('invite' | 'email' | 'account_exists' | 'password' | 'needs_migration_6' | 'not_deployed' | ...). */
export async function joinWithInvite(p: { code: string; email: string; password: string; name: string; lang: string }): Promise<void> {
  if (!supabase) throw new Error('not_deployed')
  let code = 'not_deployed'
  for (const name of SCAN_FUNCTIONS) {
    const { error } = await supabase.functions.invoke(name, { body: { action: 'join', ...p } })
    if (!error) return
    code = 'not_deployed'
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') { try { code = (await ctx.json()).error ?? 'not_deployed' } catch { /* keep */ } }
    if (code !== 'not_deployed') break
  }
  throw new Error(code)
}

/** Supabase returns at most 1000 rows per request: ask page by page, so older entries are never dropped from balances. */
const PAGE = 1000
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (;;) {
    const rows = ok(await page(out.length, out.length + PAGE - 1)) ?? []
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

export function makeSupabaseStore(sb: SupabaseClient): DataStore {
  let hid: string | null = null
  // The signed-in user from the saved session (no network call, so it also works offline).
  const userId = async () => {
    const { data } = await sb.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new Error('Not authenticated')
    return id
  }
  const householdId = async () => {
    if (hid) return hid
    const rows = ok(await sb.from('household_members').select('household_id').eq('user_id', await userId()).order('created_at', { ascending: false }).limit(1))
    hid = (rows as { household_id: string }[])[0]?.household_id ?? null
    if (!hid) throw new Error('NO_HOUSEHOLD')
    return hid
  }
  const normAccount = (a: Record<string, unknown>): Account => ({
    ...(a as unknown as Account),
    opening_balance: Number(a.opening_balance), credit_limit: num(a.credit_limit), interest_rate: num(a.interest_rate),
    min_payment: num(a.min_payment), installment_amount: num(a.installment_amount),
  })
  const normTx = (t: Record<string, unknown>): Transaction => ({ ...(t as unknown as Transaction), amount: Number(t.amount), fx_rate: Number(t.fx_rate), splits: normSplits(t.splits) })

  const invokeAlerts = async <T,>(body: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.functions.invoke('send-alerts', { body })
    if (!error) return data as T
    let code = 'not_deployed'
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') { try { code = (await ctx.json()).error ?? code } catch { /* keep */ } }
    throw new Error(code)
  }
  const prefsRow = async (p: PushPrefs, lang: 'en' | 'ru') => ({
    user_id: await userId(), household_id: await householdId(), bills: p.bills, bill_days: p.billDays, budgets: p.budgets,
    large: p.large, large_amount: p.largeAmount, lang, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Halifax', updated_at: new Date().toISOString(),
  })
  const push: PushApi = {
    publicKey: async () => {
      const r = await sb.rpc('push_public_key')
      if (r.error && MISSING.test(r.error.message)) throw new Error('needs_migration_9')
      if (!r.error && typeof r.data === 'string' && r.data) return r.data
      return (await invokeAlerts<{ publicKey: string }>({ action: 'init' })).publicKey
    },
    save: async (s, p, lang) => {
      goalOk(await sb.from('notify_prefs').upsert(await prefsRow(p, lang), { onConflict: 'user_id' }))
      goalOk(await sb.from('push_subscriptions').upsert({
        user_id: await userId(), household_id: await householdId(), endpoint: s.endpoint, p256dh: s.keys?.p256dh, auth: s.keys?.auth,
        user_agent: navigator.userAgent.slice(0, 200),
      }, { onConflict: 'endpoint' }))
    },
    savePrefs: async (p, lang) => { goalOk(await sb.from('notify_prefs').upsert(await prefsRow(p, lang), { onConflict: 'user_id' })) },
    remove: async (endpoint) => { ok(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint)) },
    test: () => invokeAlerts({ action: 'test' }),
  }

  return {
    mode: 'supabase',
    push,
    household: async () => ok(await sb.from('households').select('*').eq('id', await householdId()).single()) as Household,
    members: async () => ok(await sb.from('household_members').select('user_id,display_name,role,language').eq('household_id', await householdId())) as Member[],
    me: async () => {
      const rows = ok(await sb.from('household_members').select('user_id,display_name,role,language').eq('household_id', await householdId()).eq('user_id', await userId())) as Member[]
      return rows[0] ?? null
    },
    accounts: async () => (ok(await sb.from('accounts').select('*').eq('household_id', await householdId()).order('created_at')) as Record<string, unknown>[]).map(normAccount),
    addAccount: async (a) => { ok(await sb.from('accounts').upsert({ ...a, household_id: await householdId() }, ONCE)) },
    updateAccount: async (id, p) => { ok(await sb.from('accounts').update(p).eq('id', id)) },
    deleteAccount: async (id) => {
      const r = await sb.from('accounts').delete().eq('id', id)
      if (r.error && /foreign key|23503/i.test(`${r.error.message} ${(r.error as { code?: string }).code ?? ''}`)) throw new Error('has_transactions')
      ok(r)
    },
    categories: async () => (ok(await sb.from('categories').select('*').eq('household_id', await householdId()).order('sort')) as Category[])
      .map((c) => ({ ...c, image_url: c.image_path ? sb.storage.from('category-images').getPublicUrl(c.image_path).data.publicUrl : null })),
    addCategory: async (c) => {
      const { image_url: _u, ...row } = c as typeof c & { image_url?: unknown }
      const id = c.id ?? crypto.randomUUID()
      const r = await sb.from('categories').upsert({ ...row, id, household_id: await householdId() }, ONCE)
      if (r.error && MISSING.test(r.error.message)) throw new Error('needs_migration_5')
      ok(r)
      return id
    },
    updateCategory: async (id, p) => {
      const r = await sb.from('categories').update(p).eq('id', id)
      if (r.error && MISSING.test(r.error.message)) throw new Error('needs_migration_5')
      ok(r)
    },
    uploadCategoryImage: async (file) => {
      const path = `${await householdId()}/${crypto.randomUUID()}.jpg`
      const r = await sb.storage.from('category-images').upload(path, file, { contentType: 'image/jpeg', upsert: false })
      if (r.error && /bucket not found/i.test(r.error.message)) throw new Error('needs_migration_5')
      ok(r)
      return path
    },
    budgets: async () => (ok(await sb.from('budgets').select('*').eq('household_id', await householdId())) as Budget[]).map((b) => ({ ...b, amount: Number(b.amount) })),
    setBudget: async (b) => { ok(await sb.from('budgets').upsert({ household_id: await householdId(), category_id: b.category_id, month: b.month, amount: b.amount }, { onConflict: 'category_id,month' })) },
    transactions: async () => {
      const hh = await householdId()
      return (await allRows<Record<string, unknown>>((from, to) => sb.from('transactions').select('*').eq('household_id', hh)
        .order('txn_date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to))).map(normTx)
    },
    addTransaction: async (t) => { txOk(await sb.from('transactions').upsert({ ...txRow(t), household_id: await householdId() }, ONCE)) },
    updateTransaction: async (id, p) => { txOk(await sb.from('transactions').update(txRow(p)).eq('id', id)) },
    deleteTransaction: async (id) => { ok(await sb.from('transactions').delete().eq('id', id)) },
    rules: async () => ok(await sb.from('category_rules').select('pattern,category_id').eq('household_id', await householdId())) as { pattern: string; category_id: string }[],
    addRule: async (r) => { ok(await sb.from('category_rules').upsert({ ...r, household_id: await householdId() }, { onConflict: 'household_id,pattern' })) },
    deleteRule: async (pattern) => { ok(await sb.from('category_rules').delete().eq('household_id', await householdId()).eq('pattern', pattern)) },
    goals: async () => {
      const r = await sb.from('goals').select('*').eq('household_id', await householdId()).order('sort').order('created_at')
      if (r.error) { if (MISSING.test(r.error.message)) return null; throw new Error(r.error.message) }
      return (r.data as Record<string, unknown>[]).map((g) => ({ ...(g as unknown as Goal), target_amount: Number(g.target_amount), saved_amount: Number(g.saved_amount) }))
    },
    addGoal: async (g) => { goalOk(await sb.from('goals').upsert({ ...g, household_id: await householdId() }, ONCE)) },
    updateGoal: async (id, p) => { goalOk(await sb.from('goals').update(p).eq('id', id)) },
    deleteGoal: async (id) => { ok(await sb.from('goals').delete().eq('id', id)) },
    recurring: async () => {
      const r = await sb.from('recurring').select('*').eq('household_id', await householdId()).order('next_date')
      if (r.error) {
        // table missing until migration 0002 is run: keep the rest of the app working
        if (MISSING.test(r.error.message)) return null
        throw new Error(r.error.message)
      }
      return (r.data as Record<string, unknown>[]).map((x) => ({ ...(x as unknown as Recurring), amount: Number(x.amount) }))
    },
    addRecurring: async (x) => { ok(await sb.from('recurring').upsert({ ...x, household_id: await householdId() }, ONCE)) },
    updateRecurring: async (id, p) => { ok(await sb.from('recurring').update(p).eq('id', id)) },
    deleteRecurring: async (id) => { ok(await sb.from('recurring').delete().eq('id', id)) },
    invites: async () => {
      const r = await sb.from('invites').select('id,code,email,role,expires_at,created_at').eq('household_id', await householdId())
        .is('accepted_at', null).is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })
      if (r.error) { if (MISSING.test(r.error.message)) return null; throw new Error(r.error.message) }
      return r.data as Invite[]
    },
    createInvite: async (i) => ok(await sb.from('invites').insert({ household_id: await householdId(), role: i.role, email: i.email }).select('id,code,email,role,expires_at,created_at').single()) as Invite,
    revokeInvite: async (id) => { ok(await sb.from('invites').update({ revoked_at: new Date().toISOString() }).eq('id', id)) },
    joinRequests: async () => {
      const r = await sb.from('join_requests').select('id,user_id,email,display_name,role,status,created_at').eq('household_id', await householdId()).eq('status', 'pending').order('created_at')
      if (r.error) { if (MISSING.test(r.error.message)) return null; throw new Error(r.error.message) }
      return r.data as JoinRequest[]
    },
    decideJoin: async (id, approve) => { ok(await sb.rpc('decide_join', { p_request: id, p_approve: approve })) },
    removeMember: async (userId) => { ok(await sb.rpc('remove_member', { p_household: await householdId(), p_user: userId })) },
    requestJoin: async (code, name, lang) => ok(await sb.rpc('request_join', { p_code: code, p_display_name: name, p_language: lang })) as 'pending' | 'member',
    myJoinRequest: async () => {
      const r = await sb.from('join_requests').select('id,user_id,email,display_name,role,status,created_at').eq('user_id', await userId()).order('created_at', { ascending: false }).limit(1)
      if (r.error) return null
      return (r.data as JoinRequest[])[0] ?? null
    },
    receipts: async () => {
      const r = await sb.from('receipts').select('*').eq('household_id', await householdId()).order('purchase_date', { ascending: false, nullsFirst: false }).limit(2000)
      if (r.error) { if (MISSING.test(r.error.message)) return null; throw new Error(r.error.message) }
      const n = (v: unknown) => (v == null ? null : Number(v))
      return (r.data as Record<string, unknown>[]).map((x) => ({ ...(x as unknown as Receipt), subtotal: n(x.subtotal), tax: n(x.tax), total: n(x.total) }))
    },
    uploadReceiptFile: async (file, type) => {
      const ext = type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : 'jpg'
      const path = `${await householdId()}/${crypto.randomUUID()}.${ext}`
      ok(await sb.storage.from('receipts').upload(path, file, { contentType: type, upsert: false }))
      return path
    },
    receiptFileUrl: async (path) => (ok(await sb.storage.from('receipts').createSignedUrl(path, 3600)) as { signedUrl: string }).signedUrl,
    addReceipt: async (x) => {
      const id = x.id ?? crypto.randomUUID()
      ok(await sb.from('receipts').upsert({ ...x, id, household_id: await householdId() }, ONCE))
      return id
    },
    updateReceipt: async (id, p) => { ok(await sb.from('receipts').update(p).eq('id', id)) },
    deleteReceipt: async (x) => {
      ok(await sb.from('receipts').delete().eq('id', x.id))
      await sb.storage.from('receipts').remove([x.file_path])
    },
    addTransactionReturningId: async (t) => {
      const id = t.id ?? crypto.randomUUID()
      txOk(await sb.from('transactions').upsert({ ...txRow(t), id, household_id: await householdId() }, ONCE))
      return id
    },
    scanReceipt: async (path, categories) => {
      // 'scan-receipt' is the documented name; 'hyper-function' is the name the dashboard gave it on first deploy.
      let code = 'not_deployed'
      for (const name of SCAN_FUNCTIONS) {
        const { data, error } = await sb.functions.invoke(name, { body: { path, categories } })
        if (!error) return normalizeScan((data as { result: unknown }).result)
        // FunctionsHttpError carries our JSON body; a fetch error means this name isn't deployed: try the next one
        code = 'not_deployed'
        const ctx = (error as { context?: Response }).context
        if (ctx && typeof ctx.json === 'function') {
          try { const j = await ctx.json(); code = j.error ?? 'not_deployed'; if (j.detail) code += '|' + String(j.detail).slice(0, 160) } catch { /* keep */ }
        }
        if (code !== 'not_deployed') break
      }
      throw new Error(code)
    },
    setLanguage: async (lang) => {
      ok(await sb.from('household_members').update({ language: lang }).eq('household_id', await householdId()).eq('user_id', await userId()))
    },
  }
}
