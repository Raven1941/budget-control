import { useMemo, useState, type FormEvent } from 'react'
import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { fmtMoney } from '../lib/money'
import { todayISO } from '../lib/demoStore'
import { goalProgress, goalsPerMonth } from '../lib/goals'
import { parseAmount } from '../lib/split'
import { isCredit, type Goal, type NewGoal } from '../lib/types'
import { Card, Field, Icon, ICONS } from '../components/ui'

const GOAL_EMOJI = ['🛟', '✈️', '🏖️', '🚗', '🏠', '🎓', '💍', '👶', '🎁', '💻', '🛠️', '🐶', '🩺', '🎄', '💰', '⛵']
const GOAL_COLORS = ['#0EA5A4', '#6366F1', '#F59E0B', '#EC4899', '#3B82F6', '#84CC16', '#F97316', '#8B5CF6']

const errText = (e: unknown, t: ReturnType<typeof useI18n>['t']) => {
  const m = (e as Error).message
  return m === 'needs_migration_9' ? t('needsMigration9') : t('error', { e: m })
}

export default function Goals() {
  const { goals, goalsReady, accounts, transactions, me } = useData()
  const { t, lang } = useI18n()
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const canEdit = me?.role !== 'viewer'
  const today = todayISO()
  const active = goals.filter((g) => !g.archived)
  const monthly = goalsPerMonth(active, today, accounts, transactions)
  const open = (g: Goal | 'new') => { setEditing(g); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('goals')}</h1>
        {canEdit && goalsReady && <button type="button" className="icon-btn primary" aria-label={t('newGoal')} onClick={() => open('new')}><Icon d={ICONS.plus} /></button>}
      </header>
      {!goalsReady && <p className="note">{t('needsMigration9')}</p>}
      {editing && <GoalForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      {goalsReady && active.length === 0 && !editing && (
        <Card><div className="empty"><div className="big">🎯</div>{t('noGoals')}</div>
          {canEdit && <button type="button" className="btn primary" style={{ width: '100%' }} onClick={() => open('new')}>{t('newGoal')}</button>}</Card>
      )}
      {monthly > 0 && <div className="sum-strip"><span>{t('goalsMonthly', { x: fmtMoney(monthly, lang) })}</span></div>}
      {active.map((g) => <GoalCard key={g.id} goal={g} onEdit={canEdit ? () => open(g) : undefined} />)}
    </div>
  )
}

/** One goal: emoji, name, progress bar, saved / target and the monthly amount needed. */
export function GoalCard({ goal: g, onEdit, compact }: { goal: Goal; onEdit?: () => void; compact?: boolean }) {
  const { accounts, transactions, store, refresh } = useData()
  const { t, lang } = useI18n()
  const [mode, setMode] = useState<'add' | 'take' | null>(null)
  const [amt, setAmt] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const today = todayISO()
  const p = goalProgress(g, today, accounts, transactions)
  const color = g.color ?? '#0EA5A4'
  const linked = g.account_id ? accounts.find((a) => a.id === g.account_id) : null
  // ru: "к 30 июня 2027 г." (a month name alone would be in the wrong case)
  const dateLbl = g.target_date ? new Date(g.target_date + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', lang === 'ru' ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'short', year: 'numeric' }) : ''
  const status = p.done ? t('goalDone') : p.overdue ? t('goalOverdue', { x: fmtMoney(p.left, lang) })
    : p.perMonth != null ? t('goalPerMonth', { x: fmtMoney(p.perMonth, lang), d: dateLbl }) : t('goalNoDate', { x: fmtMoney(p.left, lang) })

  const move = async (e: FormEvent) => {
    e.preventDefault()
    const n = parseAmount(amt)
    if (!(n > 0) || !mode) return
    const next = Math.max(0, Math.round((g.saved_amount + (mode === 'add' ? n : -n)) * 100) / 100)
    try { await store.updateGoal(g.id, { saved_amount: next }); await refresh(); setMode(null); setAmt(''); setErr(null) } catch (x) { setErr(errText(x, t)) }
  }

  return (
    <Card className={`goal-card ${compact ? 'compact' : ''}`}>
      <div className="goal-head">
        <span className="goal-ico" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }} aria-hidden="true">{g.icon || '🎯'}</span>
        <div className="grow">
          <div className="strong ellipsis">{g.name}</div>
          <div className="muted small">{t('savedOf', { a: fmtMoney(p.saved, lang), b: fmtMoney(g.target_amount, lang) })}{linked ? ` · ${linked.name}` : ''}</div>
        </div>
        <span className="goal-pct" style={{ color }}>{Math.floor(p.pct)}%</span>
        {onEdit && <button type="button" className="icon-btn sm-btn" aria-label={t('editGoal')} onClick={onEdit}><Icon d={ICONS.edit} size={16} /></button>}
      </div>
      <div className="bar goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.pct)} aria-label={g.name}>
        <div className="bar-fill" style={{ width: `${p.pct}%`, background: color }} />
      </div>
      <div className={`small ${p.done ? 'text-ok strong' : p.overdue ? 'text-over strong' : 'muted'}`}>{status}</div>
      {!compact && onEdit && !linked && (
        mode ? (
          <form className="row-between gap goal-move" onSubmit={move}>
            <input className="budget-input grow" style={{ width: 'auto' }} inputMode="decimal" autoFocus aria-label={t('howMuch')} placeholder={t('howMuch')} value={amt} onChange={(e) => setAmt(e.target.value)} />
            <button type="submit" className="btn primary">{mode === 'add' ? t('addMoney') : t('takeOut')}</button>
            <button type="button" className="btn" onClick={() => { setMode(null); setAmt('') }}>{t('cancel')}</button>
          </form>
        ) : (
          <div className="row-gap goal-actions">
            <button type="button" className="btn sm" onClick={() => setMode('add')}><Icon d={ICONS.plus} size={16} />{t('addMoney')}</button>
            {g.saved_amount > 0 && <button type="button" className="btn sm" onClick={() => setMode('take')}>{t('takeOut')}</button>}
          </div>
        )
      )}
      {err && <p className="error" role="alert">{err}</p>}
    </Card>
  )
}

function GoalForm({ initial, onDone }: { initial: Goal | null; onDone: () => void }) {
  const { store, refresh, accounts, goals } = useData()
  const { t } = useI18n()
  const savingsAccts = useMemo(() => accounts.filter((a) => !a.archived && !isCredit(a.kind)), [accounts])
  const [name, setName] = useState(initial?.name ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? GOAL_EMOJI[0])
  const [color, setColor] = useState(initial?.color ?? GOAL_COLORS[goals.length % GOAL_COLORS.length])
  const [target, setTarget] = useState(initial ? String(initial.target_amount) : '')
  const [saved, setSaved] = useState(initial ? String(initial.saved_amount) : '')
  const [date, setDate] = useState(initial?.target_date ?? '')
  const [accountId, setAccountId] = useState(initial?.account_id ?? '')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setErr(t('goalName') + ': ' + t('required'))
    const tgt = parseAmount(target)
    if (!(tgt > 0)) return setErr(t('targetAmount') + ': ' + t('required'))
    const g: NewGoal = {
      name: name.trim(), icon, color, target_amount: tgt, saved_amount: Math.max(0, parseAmount(saved) || 0),
      account_id: accountId || null, target_date: date || null, archived: false, sort: initial?.sort ?? goals.length + 1,
    }
    setBusy(true); setErr(null)
    try {
      if (initial) await store.updateGoal(initial.id, g); else await store.addGoal(g)
      await refresh(); onDone()
    } catch (x) { setErr(errText(x, t)); setBusy(false) }
  }
  async function remove() {
    if (!initial || !confirm(t('confirmDeleteGoal', { n: initial.name }))) return
    try { await store.deleteGoal(initial.id); await refresh(); onDone() } catch (x) { setErr(errText(x, t)) }
  }

  return (
    <Card>
      <form className="form" onSubmit={submit}>
        <div className="row-between"><h2>{initial ? t('editGoal') : t('newGoal')}</h2>
          <button type="button" className="icon-btn" aria-label={t('close')} onClick={onDone}><Icon d={ICONS.x} size={18} /></button></div>
        <Field label={t('goalName')}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('goalNamePh')} autoFocus={!initial} /></Field>
        <div className="field"><span>{t('goalIcon')}</span>
          <div className="emoji-grid" role="radiogroup" aria-label={t('goalIcon')}>
            {GOAL_EMOJI.map((x) => <button key={x} type="button" role="radio" aria-checked={icon === x} className={`emoji-opt ${icon === x ? 'on' : ''}`} onClick={() => setIcon(x)}>{x}</button>)}
          </div>
          <div className="color-row" role="radiogroup" aria-label={t('colour')}>
            {GOAL_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
          </div>
        </div>
        <div className="grid-2">
          <Field label={t('targetAmount')}><input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="3000" /></Field>
          <Field label={t('targetDate')}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label={t('linkAccount')}>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">{t('noAccountLink')}</option>
            {savingsAccts.map((a) => <option key={a.id} value={a.id}>{a.name} ({t(`k_${a.kind}`)})</option>)}
          </select>
        </Field>
        {accountId ? <p className="muted small" style={{ margin: 0 }}>{t('linkedHint')}</p>
          : <Field label={t('savedSoFar')}><input inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} placeholder="0" /></Field>}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="row-gap">
          {initial && <button type="button" className="btn danger-outline" onClick={() => void remove()}>{t('deleteGoal')}</button>}
          <button type="submit" className="btn primary grow" disabled={busy}>{busy ? t('saving') : t('save')}</button>
        </div>
      </form>
    </Card>
  )
}
