import type { Category } from './types'

/**
 * Line icons (24×24, stroke) for the built-in categories. One drawn set looks the same on iPhone, Android and PC,
 * unlike emoji. A category the user gave its own emoji or photo keeps that.
 */
export const CAT_ICONS = {
  household: 'M4 12V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M2 14a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v4H2zM4 18v2M20 18v2',
  housing: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  utilities: 'M13 2 4 14h7l-1 8 9-12h-7z',
  groceries: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  transport: 'M3 17v-4l2-6h14l2 6v4zM3 17v2h3v-2M18 17v2h3v-2M3 13h18M7 15h.01M17 15h.01',
  kids: 'M6 8a6 6 0 0 1 12 0v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM9 21v-5h6v5M9 11h6M10 2.3V4M14 2.3V4',
  health: 'M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7zM8.5 8.5l7 7',
  eating: 'M7 2v20M4 2v6a3 3 0 0 0 6 0V2M17 22V2c-2 0-3.5 3-3.5 7.5H17',
  interest: 'M22 17l-8.5-8.5-5 5L2 7M16 17h6v-6',
  salary: 'M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18',
  income: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.01',
  insurance: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  entertainment: 'M4 4h16v16H4zM10 9l5 3-5 3z',
  clothing: 'M8 3 4 5 2 10l4 1v10h12V11l4-1-2-5-4-2a4 4 0 0 1-8 0z',
  beauty: 'M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8-5-3.6-5 3.6 1.9-5.8L4 8.8h6.1z',
  travel: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C10 3 6 3 6 6c0 2 3 2 6 2zM12 8c2-5 6-5 6-2 0 2-3 2-6 2z',
  pet: 'M12 12c-3 0-6 4-6 6.5S9 21 12 21s6-.2 6-2.5-3-6.5-6-6.5zM5 11a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 5 11zM19 11a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM9 7.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM15 7.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  other: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  transfer: 'M4 8h14l-3-3M20 16H6l3 3',
} as const
export type CatIconKey = keyof typeof CAT_ICONS

/** Icon + colour for a category, matched on its English name so it works for seeded and user categories.
 *  Order matters: "Household" must match before "Housing". */
const RULES: [RegExp, CatIconKey, string][] = [
  [/household|furni/i, 'household', '#8B5CF6'],
  [/housing|rent|mortgage|^home$/i, 'housing', '#6366F1'],
  [/phone|internet|mobile/i, 'phone', '#0EA5E9'],
  [/util|power|hydro|electric/i, 'utilities', '#F59E0B'],
  [/grocer|food|supermarket/i, 'groceries', '#10B981'],
  [/transport|fuel|gas|car|auto/i, 'transport', '#3B82F6'],
  [/kid|school|child/i, 'kids', '#EC4899'],
  [/health|pharm|medic|dental/i, 'health', '#EF4444'],
  [/eat|restaurant|cafe|coffee/i, 'eating', '#F97316'],
  [/interest|fee/i, 'interest', '#DC2626'],
  [/salary|payroll|wage/i, 'salary', '#0D9488'],
  [/income/i, 'income', '#14B8A6'],
  [/insur/i, 'insurance', '#0284C7'],
  [/entertain|fun|subscr/i, 'entertainment', '#A855F7'],
  [/cloth|shop/i, 'clothing', '#DB2777'],
  [/beauty|salon|hair/i, 'beauty', '#C026D3'],
  [/travel|vacation/i, 'travel', '#06B6D4'],
  [/gift|donat/i, 'gift', '#E11D48'],
  [/pet/i, 'pet', '#84CC16'],
]
const FALLBACK = ['#64748B', '#0EA5E9', '#A855F7', '#F43F5E', '#22C55E']

export type CatLike = Pick<Category, 'name_en'> & Partial<Pick<Category, 'icon' | 'color' | 'image_url'>>

/** The automatic icon + colour from the name (used when the user did not choose an emoji or colour). */
export function autoStyle(nameEn: string): { icon: CatIconKey; color: string } {
  for (const [re, icon, color] of RULES) if (re.test(nameEn)) return { icon, color }
  let h = 0
  for (const ch of nameEn) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { icon: 'other', color: FALLBACK[h % FALLBACK.length] }
}

/** `emoji` is set only when the user picked one; otherwise draw `icon` (a CAT_ICONS key).
 *  Pass null for a transfer, undefined for an entry without a category. */
export function catStyle(c: CatLike | undefined | null): { emoji: string | null; icon: CatIconKey; color: string } {
  if (c === null) return { emoji: null, icon: 'transfer', color: '#64748B' }   // null = a transfer / debt payment
  if (!c) return { emoji: null, icon: 'other', color: '#94A3B8' }              // undefined = no category chosen yet
  const auto = autoStyle(c.name_en)
  return { emoji: c.icon || null, icon: auto.icon, color: c.color || auto.color }
}

/** Choices offered in the category editor. */
export const EMOJI_CHOICES = [
  '🏠', '💡', '🛒', '⛽', '🚗', '🚌', '🎒', '💊', '🦷', '🍽️', '☕', '🍕', '🛋️', '🔧', '🧹', '👕', '👟', '💇',
  '🎬', '🎮', '📺', '📱', '💻', '🎵', '📚', '✈️', '🏖️', '🏨', '🎁', '🎄', '🐶', '🐱', '🐾', '👶', '🧸', '⚽',
  '🏒', '🏋️', '🚬', '🍺', '🍷', '💼', '💰', '💵', '🏦', '📉', '🛡️', '🧾', '⚡', '💧', '🔥', '🌿', '⚓', '🛠️', '❤️', '⭐', '📦',
]
export const COLOR_CHOICES = ['#10B981', '#14B8A6', '#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#EC4899', '#E11D48', '#EF4444', '#F97316', '#F59E0B', '#84CC16', '#64748B']
