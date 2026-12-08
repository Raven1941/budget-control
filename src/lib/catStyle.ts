import type { Category } from './types'

/** Emoji + colour for a category, matched on its English name so it works for seeded and user categories. */
const RULES: [RegExp, string, string][] = [
  [/hous|rent|mortgage/i, '🏠', '#6366F1'],
  [/util|power|hydro|electric|phone|internet/i, '💡', '#F59E0B'],
  [/grocer|food|supermarket/i, '🛒', '#10B981'],
  [/transport|fuel|gas|car|auto/i, '⛽', '#3B82F6'],
  [/kid|school|child/i, '🎒', '#EC4899'],
  [/health|pharm|medic|dental/i, '💊', '#EF4444'],
  [/eat|restaurant|cafe|coffee/i, '🍽️', '#F97316'],
  [/household|home|furni/i, '🛋️', '#8B5CF6'],
  [/interest|fee/i, '📉', '#DC2626'],
  [/salary|payroll|wage/i, '💼', '#0D9488'],
  [/income/i, '💰', '#14B8A6'],
  [/insur/i, '🛡️', '#0EA5E9'],
  [/entertain|fun|subscr/i, '🎬', '#A855F7'],
  [/cloth|shop/i, '👕', '#DB2777'],
  [/travel|vacation/i, '✈️', '#06B6D4'],
  [/gift|donat/i, '🎁', '#E11D48'],
  [/pet/i, '🐾', '#84CC16'],
]
const FALLBACK = ['#64748B', '#0EA5E9', '#A855F7', '#F43F5E', '#22C55E']

export function catStyle(c: Pick<Category, 'name_en'> | undefined | null): { emoji: string; color: string } {
  if (!c) return { emoji: '↔️', color: '#64748B' }
  for (const [re, emoji, color] of RULES) if (re.test(c.name_en)) return { emoji, color }
  let h = 0
  for (const ch of c.name_en) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { emoji: '📦', color: FALLBACK[h % FALLBACK.length] }
}
