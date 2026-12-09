import { useI18n, catName } from '../lib/i18n'
import { fmtMoney, round2 } from '../lib/money'
import { catStyle } from '../lib/catStyle'
import { parseAmount, rebalance, remaining, type SplitLine, type SplitState } from '../lib/split'
import type { Category, Currency } from '../lib/types'
import { CatIcon, Icon, ICONS } from './ui'

/** Lines of category + amount, with the amount still to assign shown live. */
export function SplitEditor({ total, currency, state, onChange, categories, onCancel }: {
  total: number
  currency: Currency
  state: SplitState
  onChange: (s: SplitState) => void
  categories: Category[]
  onCancel: () => void
}) {
  const { t, lang } = useI18n()
  const m = (x: number) => fmtMoney(x, lang, currency)
  const left = remaining(total, state.lines)
  const catById = new Map(categories.map((c) => [c.id, c]))
  const set = (s: SplitState) => onChange(rebalance(total, s))

  const setLine = (i: number, patch: Partial<SplitLine>) => {
    const lines = state.lines.map((l, k) => (k === i ? { ...l, ...patch } : l))
    // typing the amount of the automatic line makes it a normal line
    set({ lines, auto: patch.amount !== undefined && i === state.auto ? null : state.auto })
  }
  const removeLine = (i: number) => {
    const lines = state.lines.filter((_, k) => k !== i)
    const auto = state.auto == null ? null : i === state.auto ? null : state.auto > i ? state.auto - 1 : state.auto
    set({ lines, auto })
  }
  const addLine = () => {
    const rest = state.auto == null && left > 0 ? left.toFixed(2) : ''
    set({ ...state, lines: [...state.lines, { category_id: '', amount: rest }] })
  }
  const putRest = (i: number) => {
    const v = round2(parseAmount(state.lines[i].amount) + left)
    if (v > 0) set({ lines: state.lines.map((l, k) => (k === i ? { ...l, amount: v.toFixed(2) } : l)), auto: state.auto === i ? null : state.auto })
  }

  const tone = Math.abs(left) < 0.005 ? 'done' : left > 0 ? 'left' : 'over'
  const status = tone === 'done' ? t('allAssigned', { x: m(total) }) : tone === 'left' ? t('leftToAssign', { x: m(left) }) : t('overAssigned', { x: m(-left) })

  return (
    <div className="split-box">
      <div className="row-between">
        <span className="strong split-title"><Icon d={ICONS.split} size={18} />{t('splitBill')}</span>
        <button type="button" className="link small" onClick={onCancel}>{t('unsplit')}</button>
      </div>
      {total > 0 ? (
        <>
          <div className="split-bar" role="presentation">
            {state.lines.map((l, i) => {
              const v = parseAmount(l.amount)
              if (!(v > 0)) return null
              return <span key={i} style={{ width: `${Math.min(100, (v / total) * 100)}%`, background: l.category_id ? catStyle(catById.get(l.category_id)).color : 'var(--muted)' }} />
            })}
          </div>
          <div className={`split-status ${tone}`} role="status" aria-live="polite">{tone === 'done' ? '✓ ' : ''}{status}</div>
        </>
      ) : <div className="split-status left">{t('enterTotalFirst')}</div>}

      {state.lines.map((l, i) => {
        const c = catById.get(l.category_id)
        return (
          <div key={i} className="split-line">
            <CatIcon category={c ?? { name_en: '', icon: '❔', color: '#94A3B8' }} size="sm" />
            <select aria-label={`${t('category')} ${i + 1}`} value={l.category_id} onChange={(e) => setLine(i, { category_id: e.target.value })}>
              <option value="">{t('category')}…</option>
              {categories.map((x) => <option key={x.id} value={x.id}>{catName(x, lang)}</option>)}
            </select>
            <div className="split-amt">
              <input inputMode="decimal" aria-label={`${t('amount')} ${i + 1}`} placeholder="0.00" value={l.amount}
                onChange={(e) => setLine(i, { amount: e.target.value })} className={i === state.auto ? 'auto' : ''} />
              {i === state.auto && <span className="split-auto">{t('rest')}</span>}
            </div>
            <button type="button" className="split-x" aria-label={t('removePart')} disabled={state.lines.length <= 2} onClick={() => removeLine(i)}><Icon d={ICONS.x} size={16} /></button>
            {tone === 'left' && total > 0 && i !== state.auto && l.category_id && (
              <button type="button" className="link tiny split-rest" onClick={() => putRest(i)}>{t('putRest')} (+{m(left)})</button>
            )}
          </div>
        )
      })}
      <button type="button" className="btn sm split-add" onClick={addLine}><Icon d={ICONS.plus} size={16} />{t('addPart')}</button>
    </div>
  )
}
