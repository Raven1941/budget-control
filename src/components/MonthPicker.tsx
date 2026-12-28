import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { addMonths } from '../lib/money'
import { Icon, ICONS } from './ui'

export function MonthPicker() {
  const { month, setMonth } = useData()
  const { lang } = useI18n()
  const [y, m] = month.split('-').map(Number)
  const label = new Date(y, m - 1, 1).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')
  return (
    <div className="month-picker">
      <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><Icon d={ICONS.back} /></button>
      <h1>{label.charAt(0).toUpperCase() + label.slice(1)}</h1>
      <button type="button" className="icon-btn flip" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><Icon d={ICONS.back} /></button>
    </div>
  )
}
