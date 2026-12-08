import { useI18n } from './i18n'
import { todayISO } from './demoStore'

/** 'Today', 'Tomorrow', '12 Dec · in 4 days' or '1 Dec · Overdue'. */
export function useRelDate() {
  const { t, lang } = useI18n()
  const today = todayISO()
  return (d: string) => {
    const days = Math.round((Date.parse(d) - Date.parse(today)) / 86400000)
    const label = new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })
    if (days < 0) return `${label} · ${t('overdue')}`
    if (days === 0) return t('today')
    if (days === 1) return t('tomorrow')
    return `${label} · ${t('inDays', { n: days })}`
  }
}
