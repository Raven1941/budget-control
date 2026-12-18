import type { Transaction } from './types'
import type { Rule } from './store'

/*
 * Learned categories: the app remembers how each merchant is sorted.
 *  1. Rules: "always put Sobeys in Groceries". Saved when you save an entry (the switch is on by default),
 *     and listed under More > Learned categories, where you can change or delete them.
 *  2. History: with no rule, the category you used most often for the same merchant before.
 * Bank text like "SOBEYS #622 BEDFORD NS" and typed text like "Sobeys " both become the key "sobeys".
 */

export type { Rule }
export interface Suggestion { category_id: string; from: 'rule' | 'history'; pattern: string; uses: number }

// Card-processor prefixes that come before the real name in bank text.
const PREFIX = /^(?:(?:sq|tst|sp|pp|paypal|pos|ipn|zettle|ctlp|ch|lgt|dd|ub)\s*\*\s*|(?:pos|purchase|interac|idp|visa debit|debit|pre-?auth(?:orized)?|e-?transfer|ach)\s+)/i
const PROVINCE = /\s+(?:ab|bc|mb|nb|nl|ns|nt|nu|on|pe|qc|sk|yt|ca|can|usa|us)$/i

/** The merchant name the app learns by: lower case, no card-processor prefix, no store number, no province. */
export function merchantKey(raw: string | null | undefined): string {
  if (!raw) return ''
  let s = raw.normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 2; i++) s = s.replace(PREFIX, '').trim()
  // Cut at the first store number / reference: "sobeys #622 bedford" -> "sobeys"
  const words = s.split(' ')
  const cut = words.findIndex((w, i) => i > 0 && (/^#/.test(w) || /\d{2,}/.test(w)))
  s = (cut > 0 ? words.slice(0, cut) : words).join(' ')
  s = s.replace(/[#*]+\S*$/, '').replace(PROVINCE, '')
  s = s.replace(/[^\p{L}\p{N}&+ .-]+/gu, ' ').replace(/[ .-]+$/g, '').replace(/\s+/g, ' ').trim()
  return s.length >= 2 ? s : ''
}

const firstWord = (k: string) => k.split(' ')[0] ?? ''

/** Does this rule fit this merchant? The rule is part of the merchant name, at the start of a word. */
export function ruleMatches(pattern: string, merchant: string): boolean {
  const p = merchantKey(pattern) || pattern.toLowerCase().trim()
  const m = merchantKey(merchant)
  if (!p || !m) return false
  if (m === p) return true
  const i = (' ' + m + ' ').indexOf(' ' + p)
  return i >= 0 || (p.length >= 5 && m.includes(p))
}

/** Best category for a merchant: a rule first (the longest that fits), then your own history. */
export function suggestFor(merchant: string | null | undefined, rules: Rule[], history: Transaction[] = []): Suggestion | null {
  const key = merchantKey(merchant)
  if (!key) return null
  const rule = rules.filter((r) => ruleMatches(r.pattern, key)).sort((a, b) => b.pattern.length - a.pattern.length)[0]
  if (rule) return { category_id: rule.category_id, from: 'rule', pattern: rule.pattern, uses: 0 }
  // History: same merchant key first; otherwise the same first word (4+ letters), e.g. "sushi island delivery" -> "sushi island".
  const fw = firstWord(key)
  const exact = new Map<string, number>(), loose = new Map<string, number>()
  for (const t of history) {
    if (t.direction !== 'expense' && t.direction !== 'income') continue
    if (t.status === 'review' || !t.category_id) continue
    const k = merchantKey(t.merchant)
    if (!k) continue
    const target = k === key ? exact : fw.length >= 4 && firstWord(k) === fw ? loose : null
    if (!target) continue
    // a split bill counts for its biggest part (that is what category_id holds)
    const cat = t.category_id
    target.set(cat, (target.get(cat) ?? 0) + 1)
  }
  for (const [map, pattern] of [[exact, key], [loose, fw]] as const) {
    const best = [...map.entries()].sort((a, b) => b[1] - a[1])[0]
    if (best) return { category_id: best[0], from: 'history', pattern, uses: best[1] }
  }
  return null
}

/** Category id only (for older callers). */
export function suggestCategory(merchant: string, rules: Rule[], history: Transaction[] = []): string | null {
  return suggestFor(merchant, rules, history)?.category_id ?? null
}

/** Should saving this entry teach a rule? Only when it adds something: no rule yet, or a different category. */
export function ruleToLearn(merchant: string | null | undefined, categoryId: string | null | undefined, rules: Rule[]): Rule | null {
  const key = merchantKey(merchant)
  if (!key || !categoryId) return null
  const current = suggestFor(key, rules)
  if (current?.category_id === categoryId) return null
  return { pattern: key, category_id: categoryId }
}

/** Entries still waiting in "To review" with no category that this rule now fits. */
export function reviewFits(rule: Rule, txns: Transaction[]): Transaction[] {
  return txns.filter((t) => t.direction === 'expense' && t.status === 'review' && !t.category_id && ruleMatches(rule.pattern, t.merchant ?? ''))
}

/** How many past entries each rule fits (shown on the Learned categories page). */
export function ruleUses(rules: Rule[], txns: Transaction[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of rules) out.set(r.pattern, 0)
  for (const t of txns) {
    if (!t.merchant) continue
    const r = rules.filter((x) => ruleMatches(x.pattern, t.merchant!)).sort((a, b) => b.pattern.length - a.pattern.length)[0]
    if (r) out.set(r.pattern, (out.get(r.pattern) ?? 0) + 1)
  }
  return out
}

/** Merchants typed before, most used first (offered while typing). */
export function knownMerchants(txns: Transaction[], limit = 60): string[] {
  const byKey = new Map<string, { name: string; n: number }>()
  for (const t of txns) {
    const name = t.merchant?.trim()
    const k = merchantKey(name)
    if (!name || !k) continue
    const x = byKey.get(k)
    if (x) x.n++; else byKey.set(k, { name, n: 1 })
  }
  return [...byKey.values()].sort((a, b) => b.n - a.n).slice(0, limit).map((x) => x.name)
}
