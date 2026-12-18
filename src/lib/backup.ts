import type { Goal, Account, Budget, Category, Household, Member, Receipt, Recurring, Transaction } from './types'
import type { Rule } from './store'

export interface BackupInput {
  household: Household | null; members: Member[]; accounts: Account[]; categories: Category[]; budgets: Budget[]
  transactions: Transaction[]; rules: Rule[]; recurring: Recurring[]; receipts: Receipt[] | null; goals?: Goal[]
}

/** One JSON file with every record of the family budget (receipt photos stay in Supabase storage). */
export function backupJson(d: BackupInput, now = new Date()): string {
  const strip = <T extends object>(xs: T[]) => xs.map((x) => { const c = { ...x } as Record<string, unknown>; delete c.image_url; return c })
  return JSON.stringify({
    app: 'family-budget', format: 1, exported_at: now.toISOString(),
    household: d.household, members: d.members, accounts: d.accounts, categories: strip(d.categories), budgets: d.budgets,
    transactions: d.transactions, category_rules: d.rules, recurring: d.recurring, receipts: d.receipts ?? [], goals: d.goals ?? [],
    counts: { transactions: d.transactions.length, accounts: d.accounts.length, receipts: d.receipts?.length ?? 0 },
  }, null, 2)
}
