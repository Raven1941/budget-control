import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { DataStore } from './store'
import type { Account, Budget, Category, Household, Member, Transaction } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null

const num = (v: unknown) => (v == null ? null : Number(v))

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

/** Supabase-backed store for the signed-in user's (first) household. */
export function makeSupabaseStore(sb: SupabaseClient): DataStore {
  let hid: string | null = null
  const householdId = async () => {
    if (hid) return hid
    const { data: u } = await sb.auth.getUser()
    const rows = ok(await sb.from('household_members').select('household_id').eq('user_id', u.user?.id ?? '').limit(1))
    hid = (rows as { household_id: string }[])[0]?.household_id ?? null
    if (!hid) throw new Error('NO_HOUSEHOLD')
    return hid
  }
  const normAccount = (a: Record<string, unknown>): Account => ({
    ...(a as unknown as Account),
    opening_balance: Number(a.opening_balance), credit_limit: num(a.credit_limit), interest_rate: num(a.interest_rate),
    min_payment: num(a.min_payment), installment_amount: num(a.installment_amount),
  })
  const normTx = (t: Record<string, unknown>): Transaction => ({ ...(t as unknown as Transaction), amount: Number(t.amount), fx_rate: Number(t.fx_rate) })

  return {
    mode: 'supabase',
    household: async () => ok(await sb.from('households').select('*').eq('id', await householdId()).single()) as Household,
    members: async () => ok(await sb.from('household_members').select('user_id,display_name,role,language').eq('household_id', await householdId())) as Member[],
    me: async () => {
      const { data: u } = await sb.auth.getUser()
      const rows = ok(await sb.from('household_members').select('user_id,display_name,role,language').eq('household_id', await householdId()).eq('user_id', u.user?.id ?? '')) as Member[]
      return rows[0] ?? null
    },
    accounts: async () => (ok(await sb.from('accounts').select('*').eq('household_id', await householdId()).order('created_at')) as Record<string, unknown>[]).map(normAccount),
    addAccount: async (a) => { ok(await sb.from('accounts').insert({ ...a, household_id: await householdId() })) },
    updateAccount: async (id, p) => { ok(await sb.from('accounts').update(p).eq('id', id)) },
    categories: async () => ok(await sb.from('categories').select('*').eq('household_id', await householdId()).order('sort')) as Category[],
    budgets: async () => (ok(await sb.from('budgets').select('*').eq('household_id', await householdId())) as Budget[]).map((b) => ({ ...b, amount: Number(b.amount) })),
    setBudget: async (b) => { ok(await sb.from('budgets').upsert({ household_id: await householdId(), category_id: b.category_id, month: b.month, amount: b.amount }, { onConflict: 'category_id,month' })) },
    transactions: async () => (ok(await sb.from('transactions').select('*').eq('household_id', await householdId()).order('txn_date', { ascending: false }).limit(5000)) as Record<string, unknown>[]).map(normTx),
    addTransaction: async (t) => { ok(await sb.from('transactions').insert({ ...t, household_id: await householdId() })) },
    updateTransaction: async (id, p) => { ok(await sb.from('transactions').update(p).eq('id', id)) },
    deleteTransaction: async (id) => { ok(await sb.from('transactions').delete().eq('id', id)) },
    rules: async () => ok(await sb.from('category_rules').select('pattern,category_id').eq('household_id', await householdId())) as { pattern: string; category_id: string }[],
    addRule: async (r) => { ok(await sb.from('category_rules').upsert({ ...r, household_id: await householdId() }, { onConflict: 'household_id,pattern' })) },
    setLanguage: async (lang) => {
      const { data: u } = await sb.auth.getUser()
      ok(await sb.from('household_members').update({ language: lang }).eq('household_id', await householdId()).eq('user_id', u.user?.id ?? ''))
    },
  }
}
