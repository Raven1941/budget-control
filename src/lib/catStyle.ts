import type { Category } from './types'

/** Picture (an emoji from catPics.ts) + colour for a category, matched on its name so it works for seeded and user
 *  categories. The first match wins, so order matters: "Household" before "Housing", "Pet food" before "food". */
const RULES: [RegExp, string, string][] = [
  [/household|furni|быт|мебель|^дом$/i, '🛋️', '#8B5CF6'],
  [/housing|rent\b|mortgage|^home$|жиль|аренд|ипотек|квартир/i, '🏠', '#6366F1'],
  [/phone|internet|mobile|телефон|интернет|связь/i, '📱', '#0EA5E9'],
  [/util|power|hydro|electric|коммунал|электр/i, '💡', '#F59E0B'],
  [/\bpets?\b|\bcats?\b|\bdogs?\b|питом|кошк|котик|собак/i, '🐾', '#84CC16'],
  [/alcohol|liquor|wine|beer|алкогол|вино|пиво/i, '🍷', '#BE123C'],
  [/beauty|salon|hair|nail|cosmet|красот|маникюр|космет|парикмах/i, '💅', '#C026D3'],
  [/eat|restaurant|cafe|coffee|кафе|ресторан|кофе/i, '🍽️', '#F97316'],
  [/grocer|food|supermarket|продукт|\bеда|^еда/i, '🛒', '#10B981'],
  [/health|pharm|medic|dental|здоров|аптек|врач/i, '💊', '#EF4444'],
  [/transport|fuel|\bgas\b|\bcars?\b|\bauto|транспорт|топлив|бензин|машин/i, '🚗', '#3B82F6'],
  [/kid|school|child|дет[иск]|школ|садик/i, '🎒', '#EC4899'],
  [/interest|\bfees?\b|процент|комисс/i, '🏦', '#DC2626'],
  [/salary|payroll|wage|зарплат/i, '💼', '#0D9488'],
  [/income|доход/i, '💰', '#14B8A6'],
  [/insur|страхов/i, '🛡️', '#0284C7'],
  [/sport|fitness|\bgym\b|спорт|фитнес/i, '🏋️', '#F97316'],
  [/entertain|\bfun\b|subscr|развлеч|подписк/i, '🎬', '#A855F7'],
  [/cloth|shop|одежд|обувь/i, '👕', '#DB2777'],
  [/travel|vacation|путешеств|отпуск/i, '✈️', '#06B6D4'],
  [/gift|donat|подар/i, '🎁', '#E11D48'],
]
const FALLBACK = ['#64748B', '#0EA5E9', '#A855F7', '#F43F5E', '#22C55E']

export type CatLike = Pick<Category, 'name_en'> & Partial<Pick<Category, 'icon' | 'color' | 'image_url'>>
type CatLook = { icon: string; color: string }

/** The automatic picture + colour from the name (used when the user did not choose their own). */
export function autoStyle(nameEn: string): CatLook {
  for (const [re, icon, color] of RULES) if (re.test(nameEn)) return { icon, color }
  let h = 0
  for (const ch of nameEn) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { icon: '📦', color: FALLBACK[h % FALLBACK.length] }
}

/** `icon` is an emoji: drawn as a picture when catPics.ts has one, as text otherwise.
 *  Pass null for a transfer, undefined for an entry without a category. */
export function catStyle(c: CatLike | undefined | null): CatLook {
  if (c === null) return { icon: '🔁', color: '#64748B' }   // null = a transfer / debt payment
  if (!c) return { icon: '📌', color: '#94A3B8' }           // undefined = no category chosen yet
  const auto = autoStyle(c.name_en)
  return { icon: c.icon || auto.icon, color: c.color || auto.color }
}

export const COLOR_CHOICES = ['#10B981', '#14B8A6', '#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#EC4899', '#E11D48', '#EF4444', '#F97316', '#F59E0B', '#84CC16', '#64748B']
