import { useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { useI18n, type TKey } from '../lib/i18n'
import type { Invite } from '../lib/types'
import { Card, Field, Icon, ICONS } from './ui'
import { joinErrorKey } from '../lib/joinErrors'

const linkFor = (code: string) => `${location.origin}${location.pathname}#/join?code=${code}`

export function FamilySection() {
  const { members, me, joinRequests, store, refresh } = useData()
  const { t, lang } = useI18n()
  const owner = me?.role === 'owner'
  const [invites, setInvites] = useState<Invite[] | null | undefined>(undefined)
  const [creating, setCreating] = useState(false)
  const [role, setRole] = useState<'member' | 'viewer'>('member')
  const [email, setEmail] = useState('')
  const [fresh, setFresh] = useState<Invite | null>(null)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => { if (owner) store.invites().then(setInvites).catch(() => setInvites(null)) }, [owner, store])
  const reload = async () => { setInvites(await store.invites().catch(() => null)); await refresh() }
  const fmtD = (d: string) => new Date(d).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })

  async function create() {
    setErr(null)
    try {
      const inv = await store.createInvite({ role, email: email.trim() || null })
      setFresh(inv); setCreating(false); setEmail(''); await reload()
    } catch (e) { setErr(t('error', { e: (e as Error).message })) }
  }
  async function copy(code: string) {
    try { await navigator.clipboard.writeText(linkFor(code)); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }
  async function share(code: string) {
    const text = t('shareText', { c: code })
    if (navigator.share) { try { await navigator.share({ title: t('appName'), text, url: linkFor(code) }) } catch { /* cancelled */ } }
    else void copy(code)
  }
  async function decide(id: string, approve: boolean) {
    try { await store.decideJoin(id, approve); await reload() } catch (e) { setErr(t('error', { e: (e as Error).message })) }
  }
  async function remove(userId: string, name: string) {
    if (!window.confirm(t('confirmRemove', { n: name }))) return
    try { await store.removeMember(userId); await reload() } catch (e) { setErr(t('error', { e: (e as Error).message })) }
  }

  return (
    <>
      <div className="section-title"><h2>{t('family')}</h2><span className="muted small">{members.length}</span></div>
      {owner && joinRequests.length > 0 && (
        <Card className="menu-list" >
          <div className="menu-item" style={{ cursor: 'default', background: 'var(--orange-soft)' }}><span className="strong">{t('joinRequests')}</span></div>
          {joinRequests.map((r) => (
            <div key={r.id} className="menu-item" style={{ cursor: 'default', flexWrap: 'wrap' }}>
              <span className="avatar">{r.display_name.charAt(0).toUpperCase()}</span>
              <span className="grow" style={{ minWidth: 0 }}><span className="strong">{r.display_name}</span><br /><span className="muted small ellipsis" style={{ display: 'block' }}>{r.email} · {t(`role_${r.role}` as TKey)}</span>
                <span className="row-actions">
                  <button type="button" className="btn primary sm" onClick={() => decide(r.id, true)}>{t('approve')}</button>
                  <button type="button" className="btn sm" onClick={() => decide(r.id, false)}>{t('decline')}</button>
                </span>
              </span>
            </div>
          ))}
        </Card>
      )}
      <Card className="menu-list">
        {members.map((m) => (
          <div key={m.user_id} className="menu-item" style={{ cursor: 'default' }}>
            <span className="avatar">{m.display_name.charAt(0).toUpperCase()}</span>
            <span className="grow">{m.display_name}{m.user_id === me?.user_id ? <span className="muted"> ({t('you')})</span> : null}</span>
            <span className="muted small">{t(`role_${m.role}` as TKey)}</span>
            {owner && m.user_id !== me?.user_id && <button type="button" className="link small danger" onClick={() => remove(m.user_id, m.display_name)}>{t('remove')}</button>}
          </div>
        ))}
        {owner && invites !== null && !creating && (
          <button type="button" className="menu-item" style={{ color: 'var(--teal-ink)', fontWeight: 600 }} onClick={() => { setCreating(true); setFresh(null) }}>
            <Icon d={ICONS.users} />{t('inviteMember')}<span className="chev"><Icon d={ICONS.plus} size={18} /></span>
          </button>
        )}
      </Card>
      {owner && invites === null && <p className="note">{t('needsMigration3')}</p>}

      {creating && (
        <Card className="form">
          <h2>{t('inviteMember')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('access')}>
            {(['member', 'viewer'] as const).map((r) => <button key={r} type="button" role="radio" aria-checked={role === r} className={role === r ? 'on' : ''} onClick={() => setRole(r)}>{t(`role_${r}`)}</button>)}
          </div>
          <Field label={t('onlyEmail')}><input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
          <div className="row-actions"><button type="button" className="btn primary" onClick={create}>{t('inviteMember')}</button><button type="button" className="btn" onClick={() => setCreating(false)}>{t('cancel')}</button></div>
        </Card>
      )}

      {fresh && (
        <Card className="invite-card">
          <div className="muted small">{t('inviteCode')}</div>
          <div className="invite-code">{fresh.code}</div>
          <p className="muted small" style={{ margin: '0 0 10px' }}>{t('inviteHow')}</p>
          <div className="grid-2">
            <button type="button" className="btn primary" onClick={() => share(fresh.code)}>{t('share')}</button>
            <button type="button" className="btn" onClick={() => copy(fresh.code)}>{copied ? `✓ ${t('copied')}` : t('copyLink')}</button>
          </div>
        </Card>
      )}

      {owner && invites && invites.length > 0 && (
        <Card className="menu-list">
          {invites.map((i) => (
            <div key={i.id} className="menu-item" style={{ cursor: 'default' }}>
              <span className="invite-chip">{i.code}</span>
              <span className="grow small"><span className="strong">{t(`role_${i.role}` as TKey)}</span>{i.email ? ` · ${i.email}` : ''}<br /><span className="muted">{t('validUntil', { d: fmtD(i.expires_at) })}</span></span>
              <button type="button" className="link small" onClick={() => share(i.code)}>{t('share')}</button>
              <button type="button" className="link small danger" onClick={async () => { await store.revokeInvite(i.id); await reload() }}>{t('revoke')}</button>
            </div>
          ))}
        </Card>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      {members.length === 1 && <JoinOther />}
    </>
  )
}

/** For someone who made their own family by mistake: ask to join another one. */
function JoinOther() {
  const { me, store } = useData()
  const { t, lang } = useI18n()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [name, setName] = useState(me?.display_name ?? '')
  const [status, setStatus] = useState<'pending' | 'approved' | 'declined' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    store.myJoinRequest().then((r) => { if (r && r.status === 'pending') { setStatus('pending'); setOpen(true) } }).catch(() => {})
  }, [store])
  useEffect(() => {
    if (status !== 'pending') return
    const id = setInterval(() => {
      store.myJoinRequest().then((r) => {
        if (r?.status === 'approved') { setStatus('approved'); setTimeout(() => location.reload(), 1200) }
        else if (r?.status === 'declined') setStatus('declined')
      }).catch(() => {})
    }, 8000)
    return () => clearInterval(id)
  }, [status, store])

  async function send() {
    setErr(null); setBusy(true)
    try {
      const r = await store.requestJoin(code, name, lang)
      if (r === 'member') location.reload(); else setStatus('pending')
    } catch (e) { const m = (e as Error).message; const k = joinErrorKey(m); setErr(k ? t(k) : t('error', { e: m })) } finally { setBusy(false) }
  }

  if (!open) return <button type="button" className="btn ghost" onClick={() => setOpen(true)}>{t('joinOther')}</button>
  return (
    <Card className="form">
      <h2 className="h-sm" style={{ margin: 0 }}>{t('joinOther')}</h2>
      {status === 'pending' && <><p className="note" style={{ margin: 0 }}>{t('waitingApproval')}</p><p className="muted small" style={{ margin: 0 }}>{t('waitingAuto')}</p></>}
      {status === 'approved' && <p className="note" style={{ margin: 0 }}>{t('approvedReload')}</p>}
      {status === 'declined' && <p className="error" style={{ margin: 0 }}>{t('declined')}</p>}
      {(status === null || status === 'declined') && (
        <>
          <p className="muted small" style={{ margin: 0 }}>{t('joinOtherHint')}</p>
          <Field label={t('yourName')}><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('inviteCode')}><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" autoCapitalize="characters" style={{ letterSpacing: '.15em', fontWeight: 700 }} /></Field>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="row-actions">
            <button type="button" className="btn primary" disabled={busy || !code.trim() || !name.trim()} onClick={send}>{t('join')}</button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button>
          </div>
        </>
      )}
    </Card>
  )
}
