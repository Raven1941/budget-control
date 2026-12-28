import { round2 } from './money'
import type { Category, ReceiptItem, Transaction, TxSplit } from './types'

/*
 * Split expenses: one bill (one bank charge) shared between several categories,
 * e.g. a supermarket receipt = Groceries 60 + Household 20 + Alcohol 15.
 * The transaction keeps its full amount (so account balances and bank matching stay simple);
 * `splits` says how much of it each category gets.
 */

/** The category parts of a transaction. A normal transaction is one part with its full amount. */
export function txParts(t: Pick<Transaction, 'amount' | 'category_id' | 'splits'>): TxSplit[] {
  if (t.splits && t.splits.length > 1) return t.splits
  return t.category_id ? [{ category_id: t.category_id, amount: t.amount }] : []
}

export const isSplit = (t: Pick<Transaction, 'splits'>) => !!t.splits && t.splits.length > 1

/**
 * How much of a transaction belongs to one category (in its own currency).
 * No category given = the full amount. Used when the list is filtered by category,
 * so a split bill counts only its share (e.g. 1.04 of a 302.64 Costco bill), not the whole bill.
 */
export function amountIn(t: Pick<Transaction, 'amount' | 'category_id' | 'splits'>, categoryId?: string | null): number {
  if (!categoryId) return t.amount
  return round2(txParts(t).filter((p) => p.category_id === categoryId).reduce((s, p) => s + p.amount, 0))
}

/** Line being edited in the form: amount is still text. */
export interface SplitLine { category_id: string; amount: string }

/** "12.50", "12,50", "1 234,56", "1,234.56" and "1,234" (thousands) all work; anything else is 0. */
export const parseAmount = (s: string) => {
  let v = s.replace(/[\s$]/g, '')
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(v)) v = v.replace(/,/g, '')
  else if (/^\d{1,3}(\.\d{3})+,\d*$/.test(v)) v = v.replace(/\./g, '')
  const x = Number(v.replace(',', '.'))
  return Number.isFinite(x) ? round2(x) : 0
}

/** Amount still to assign: total minus the lines (negative = lines add up to more than the total). */
export function remaining(total: number, lines: SplitLine[]): number {
  return round2(total - lines.reduce((s, l) => s + parseAmount(l.amount), 0))
}

export type SplitError = 'split_category' | 'split_amount' | 'split_sum'

/**
 * Check form lines and turn them into saved parts. Lines with the same category are added together.
 * Returns the parts (biggest first) or an error code.
 */
export function finishSplit(total: number, lines: SplitLine[]): { parts: TxSplit[] } | { error: SplitError } {
  const used = lines.filter((l) => l.category_id || parseAmount(l.amount) !== 0)
  if (used.some((l) => !l.category_id)) return { error: 'split_category' }
  if (used.some((l) => !(parseAmount(l.amount) > 0))) return { error: 'split_amount' }
  if (Math.abs(remaining(total, used)) > 0.005) return { error: 'split_sum' }
  const byCat = new Map<string, number>()
  for (const l of used) byCat.set(l.category_id, round2((byCat.get(l.category_id) ?? 0) + parseAmount(l.amount)))
  const parts = [...byCat.entries()].map(([category_id, amount]) => ({ category_id, amount })).sort((a, b) => b.amount - a.amount)
  return { parts }
}

/** Fields to save on the transaction for these parts: one part = a normal transaction. */
export function splitFields(parts: TxSplit[]): { category_id: string; splits: TxSplit[] | null } {
  return { category_id: parts[0].category_id, splits: parts.length > 1 ? parts : null }
}

/**
 * Suggested split from the AI's per-item categories. Tax and rounding are shared in proportion,
 * so the parts add up exactly to the receipt total. Returns null when everything is one category
 * (or the items can't be trusted).
 */
export function splitFromItems(items: ReceiptItem[], total: number | null, categories: Category[], fallback: string | null): SplitLine[] | null {
  if (!total || total <= 0) return null
  const find = (name: string | null | undefined) => {
    if (!name) return null
    const h = name.toLowerCase()
    return categories.find((c) => !c.archived && c.kind !== 'income' && (c.name_en.toLowerCase() === h || c.name_ru.toLowerCase() === h))?.id ?? null
  }
  const byCat = new Map<string, number>()
  for (const i of items) {
    if (i.total == null || i.total <= 0) continue
    const c = find(i.category) ?? fallback
    if (!c) return null
    byCat.set(c, (byCat.get(c) ?? 0) + i.total)
  }
  if (byCat.size < 2) return null
  const itemsSum = [...byCat.values()].reduce((s, x) => s + x, 0)
  // Items should explain most of the bill; otherwise the reading is unreliable.
  if (itemsSum <= 0 || itemsSum > total * 1.05 || itemsSum < total * 0.6) return null
  const entries = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const lines = entries.map(([category_id, v]) => ({ category_id, amount: round2((v / itemsSum) * total) }))
  // put the rounding cents on the biggest line
  const diff = round2(total - lines.reduce((s, l) => s + l.amount, 0))
  lines[0].amount = round2(lines[0].amount + diff)
  return lines.map((l) => ({ category_id: l.category_id, amount: l.amount.toFixed(2) }))
}

/** Clean splits read from the database (amounts may arrive as strings). */
export function normSplits(v: unknown): TxSplit[] | null {
  if (!Array.isArray(v)) return null
  const out = v
    .map((x) => (x && typeof x === 'object' ? x as Record<string, unknown> : {}))
    .filter((x) => typeof x.category_id === 'string')
    .map((x) => ({ category_id: x.category_id as string, amount: round2(Number(x.amount) || 0) }))
  return out.length > 1 ? out : null
}

export interface SplitState {
  lines: SplitLine[]
  /** Line that takes "the rest" automatically until the user types its amount; null = none. */
  auto: number | null
}

/** Start splitting a bill: the chosen category keeps the whole amount until other parts are typed. */
export function startSplit(total: number, categoryId: string): SplitState {
  return { lines: [{ category_id: categoryId, amount: total > 0 ? total.toFixed(2) : '' }, { category_id: '', amount: '' }], auto: 0 }
}

/** Recalculate the automatic "rest" line. */
export function rebalance(total: number, s: SplitState): SplitState {
  if (s.auto == null || !s.lines[s.auto]) return s
  const others = s.lines.reduce((sum, l, i) => (i === s.auto ? sum : sum + parseAmount(l.amount)), 0)
  const rest = Math.max(0, round2(total - others))
  const lines = s.lines.map((l, i) => (i === s.auto ? { ...l, amount: total > 0 ? rest.toFixed(2) : '' } : l))
  return { ...s, lines }
}
