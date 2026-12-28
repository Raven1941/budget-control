import type { Currency, Lang } from './types'

export const round2 = (n: number) => Math.round(n * 100) / 100

export function fmtMoney(n: number, lang: Lang, currency: Currency = 'CAD'): string {
  return new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-CA', {
    style: 'currency', currency, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(n)
}

/** Whole dollars, with the same currency sign as fmtMoney. */
export function fmtMoney0(n: number, lang: Lang, currency: Currency = 'CAD'): string {
  return new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-CA', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(n)
}

export function monthStart(d: string | Date): string {
  const s = typeof d === 'string' ? d : toISODate(d)
  return s.slice(0, 7) + '-01'
}

export function toISODate(d: Date): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return toISODate(d)
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Default exchange rates to CAD; editable per transaction. */
export const DEFAULT_FX: Record<Currency, number> = { CAD: 1, USD: 1.39, UAH: 0.033 }
