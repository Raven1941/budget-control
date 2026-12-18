import { fmtMoney } from './money'
import type { Alert } from './alerts'
import type { Category, Currency, Lang } from './types'
import type { TKey } from './i18n'

type T = (k: TKey, v?: Record<string, string | number>) => string

/** Title and text of an alert, in the app language. Same wording as the push from the server (send-alerts). */
export function alertText(a: Alert, today: string, t: T, lang: Lang, catById: Map<string, Category>): { title: string; body: string } {
  const m = fmtMoney(a.amount, lang, a.currency as Currency)
  const day = (d: string) => new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })
  if (a.kind === 'bill') {
    const w = a.date < today ? t('w_overdue') : a.date === today ? t('w_today') : t('w_on', { d: day(a.date) })
    return { title: t('a_bill', { w, n: a.subject }), body: m }
  }
  if (a.kind === 'budget_over' || a.kind === 'budget_warn') {
    const c = catById.get(a.subject)
    const n = c ? (lang === 'ru' ? c.name_ru : c.name_en) : '—'
    return a.kind === 'budget_over'
      ? { title: t('a_budget_over', { n }), body: t('a_budget_over_b', { x: m, p: a.pct ?? 0 }) }
      : { title: t('a_budget_warn', { n, p: a.pct ?? 0 }), body: t('a_budget_warn_b', { x: m }) }
  }
  return { title: t('a_large', { n: a.subject || '—' }), body: `${m} · ${day(a.date)}` }
}
