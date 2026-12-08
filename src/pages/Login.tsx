import { useEffect, useState, type FormEvent } from 'react'
import { joinWithInvite, supabase } from '../lib/supabaseStore'
import { useI18n, type TKey } from '../lib/i18n'
import { Field } from '../components/ui'
import { useData } from '../lib/data'
import { joinErrorKey } from '../lib/joinErrors'

export function Login() {
  const { t, lang, setLang } = useI18n()
  const [method, setMethod] = useState<'password' | 'code' | 'invite'>(localStorage.getItem('joinCode') ? 'invite' : 'password')
  // Opened from an invite link: most likely a new person, so start on "Create account".
  const [signUp, setSignUp] = useState(false)
  const [inv, setInv] = useState({ name: '', code: localStorage.getItem('joinCode') ?? '' })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sb = supabase!
  const friendly = (m: string) => {
    const x = m.toLowerCase()
    if (x.includes('invalid login')) return t('errInvalid')
    if (x.includes('already registered') || x.includes('already been registered')) return t('errExists')
    if (x.includes('rate limit')) return t('errRate')
    return m
  }

  async function run(fn: () => Promise<{ error: { message: string } | null }>) {
    setBusy(true); setErr(null); setInfo(null)
    try { const { error } = await fn(); if (error) setErr(friendly(error.message)); return !error } finally { setBusy(false) }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault()
    if (signUp) {
      const ok = await run(async () => {
        const r = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
        if (!r.error && !r.data.session) setInfo(t('checkEmailConfirm'))
        return r
      })
      if (ok) setSignUp(false)
    } else {
      await run(() => sb.auth.signInWithPassword({ email, password }))
    }
  }

  async function submitInvite(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(null); setInfo(null)
    try {
      await joinWithInvite({ code: inv.code.trim(), email: email.trim(), password, name: inv.name.trim(), lang })
      localStorage.removeItem('joinCode')
      const r = await sb.auth.signInWithPassword({ email: email.trim(), password })
      if (r.error) setErr(friendly(r.error.message))
      // Signed in: the app now shows "waiting for approval" until the owner approves.
    } catch (e2) {
      const c = (e2 as Error).message
      const keys: Record<string, TKey> = { invite: 'errCodeInvalid', email: 'errCodeEmail', account_exists: 'errAccountExists', password: 'passwordMin', needs_migration_6: 'errJoinSetup', not_deployed: 'errJoinSetup', bad_request: 'errJoinFields' }
      setErr(keys[c] ? t(keys[c]) : t('error', { e: c }))
      if (c === 'account_exists') setMethod('password')
    } finally { setBusy(false) }
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    if (await run(() => sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } }))) setCodeSent(true)
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault()
    await run(() => sb.auth.verifyOtp({ email, token: code.trim(), type: 'email' }))
  }

  return (
    <div className="page narrow">
      <div className="row-between" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn sm" onClick={() => setLang(lang === 'en' ? 'ru' : 'en')}>{lang === 'en' ? 'Русский' : 'English'}</button></div>
      <div className="auth-hero">
        <img src="/favicon.svg" alt="" width={72} height={72} style={{ borderRadius: 22, boxShadow: 'var(--shadow-lg)' }} />
        <h1>{t('appName')}</h1>
        <div className="muted">{method === 'invite' ? t('joinNow') : signUp ? t('createAccount') : t('signIn')}</div>
      </div>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={method === 'password'} className={method === 'password' ? 'on' : ''} onClick={() => setMethod('password')}>{t('byPassword')}</button>
        <button type="button" role="tab" aria-selected={method === 'code'} className={method === 'code' ? 'on' : ''} onClick={() => { setMethod('code'); setSignUp(false) }}>{t('byCode')}</button>
        <button type="button" role="tab" aria-selected={method === 'invite'} className={method === 'invite' ? 'on' : ''} onClick={() => { setMethod('invite'); setErr(null) }}>{t('byInvite')}</button>
      </div>

      {method === 'invite' && (
        <form className="form" onSubmit={submitInvite}>
          <p className="note" style={{ margin: 0 }}>{t('inviteFormHint')}</p>
          <Field label={t('yourName')}><input required autoComplete="given-name" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} /></Field>
          <Field label={t('email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={`${t('password')} (${t('passwordMin')})`}><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Field label={t('inviteCode')}><input required value={inv.code} onChange={(e) => setInv({ ...inv, code: e.target.value.toUpperCase() })} placeholder="A1B2C3D4" autoCapitalize="characters" style={{ letterSpacing: '.15em', fontWeight: 700 }} /></Field>
          <button type="submit" className="btn primary lg" disabled={busy}>{t('joinNow')}</button>
        </form>
      )}

      {method === 'password' && (
        <form className="form" onSubmit={submitPassword}>
          <Field label={t('email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={signUp ? `${t('password')} (${t('passwordMin')})` : t('password')}>
            <input type="password" required minLength={signUp ? 8 : undefined} autoComplete={signUp ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <button type="submit" className="btn primary lg" disabled={busy}>{signUp ? t('createAccount') : t('signIn')}</button>
          <button type="button" className="link strong" onClick={() => { setSignUp(!signUp); setErr(null); setInfo(null) }}>{signUp ? t('haveAccount') : t('newHere')}</button>
        </form>
      )}

      {method === 'code' && (!codeSent ? (
        <form className="form" onSubmit={sendCode}>
          <Field label={t('email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <button type="submit" className="btn primary lg" disabled={busy}>{t('sendCode')}</button>
        </form>
      ) : (
        <form className="form" onSubmit={verifyCode}>
          <p className="note">{t('codeSent')}</p>
          <Field label={t('code')}><input inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <button type="submit" className="btn primary lg" disabled={busy}>{t('verify')}</button>
          <button type="button" className="link" onClick={() => { setCodeSent(false); setCode('') }}>{t('sendCode')}</button>
        </form>
      ))}

      {info && <p className="note">{info}</p>}
      {err && <p className="error" role="alert">{err}</p>}
    </div>
  )
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n()
  const { store } = useData()
  const savedCode = localStorage.getItem('joinCode') ?? ''
  const [mode, setMode] = useState<'new' | 'join'>(savedCode ? 'join' : 'new')
  const [name, setName] = useState('')
  const [family, setFamily] = useState('')
  const [code, setCode] = useState(savedCode)
  const [status, setStatus] = useState<'pending' | 'declined' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    store.myJoinRequest().then((r) => { if (r && r.status !== 'approved') setStatus(r.status) }).catch(() => {})
  }, [store])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(null); setBusy(true)
    try {
      if (mode === 'new') {
        const { error } = await supabase!.rpc('create_household', { p_name: family || 'Family', p_display_name: name, p_language: lang })
        if (error) throw new Error(error.message)
        onDone()
      } else {
        const r = await store.requestJoin(code, name, lang)
        localStorage.removeItem('joinCode')
        if (r === 'member') onDone(); else setStatus('pending')
      }
    } catch (e2) { const m = (e2 as Error).message; const k = joinErrorKey(m); setErr(k ? t(k) : m) } finally { setBusy(false) }
  }

  // While waiting, check every 8 s whether the owner has decided.
  useEffect(() => {
    if (status !== 'pending') return
    const id = setInterval(() => {
      store.myJoinRequest().then((r) => {
        if (r?.status === 'approved') onDone()
        else if (r?.status === 'declined') setStatus('declined')
      }).catch(() => {})
    }, 8000)
    return () => clearInterval(id)
  }, [status, store, onDone])

  if (status) return (
    <div className="page narrow">
      <div className="auth-hero"><img src="/favicon.svg" alt="" width={64} height={64} style={{ borderRadius: 20 }} /><h1>{t('joinFamily')}</h1></div>
      <p className={status === 'declined' ? 'error' : 'note'}>{status === 'declined' ? t('declined') : t('waitingApproval')}</p>
      {status === 'pending' && <p className="muted small" style={{ margin: 0, textAlign: 'center' }}>{t('waitingAuto')}</p>}
      {status === 'pending' && <button type="button" className="btn primary lg" onClick={() => onDone()}>{t('checkAgain')}</button>}
      {status === 'declined' && <button type="button" className="btn lg" onClick={() => { setStatus(null); setMode('join') }}>{t('joinFamily')}</button>}
      <button type="button" className="btn ghost" onClick={() => supabase?.auth.signOut().then(() => location.reload())}>{t('signOut')}</button>
    </div>
  )

  return (
    <form className="page narrow" onSubmit={submit}>
      <div className="auth-hero"><img src="/favicon.svg" alt="" width={64} height={64} style={{ borderRadius: 20 }} /><h1>{t('createHousehold')}</h1></div>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'new'} className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>{t('newFamily')}</button>
        <button type="button" role="tab" aria-selected={mode === 'join'} className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>{t('joinFamily')}</button>
      </div>
      <Field label={t('yourName')}><input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></Field>
      {mode === 'new'
        ? <Field label={t('householdName')}><input value={family} onChange={(e) => setFamily(e.target.value)} /></Field>
        : <>
            <Field label={t('inviteCode')}><input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" autoCapitalize="characters" style={{ letterSpacing: '.15em', fontWeight: 700 }} /></Field>
            <p className="muted small" style={{ margin: 0 }}>{t('joinHint')}</p>
          </>}
      {err && <p className="error" role="alert">{err}</p>}
      <button type="submit" className="btn primary lg" disabled={busy}>{mode === 'new' ? t('create') : t('join')}</button>
      <button type="button" className="btn ghost" onClick={() => supabase?.auth.signOut().then(() => location.reload())}>{t('signOut')}</button>
    </form>
  )
}
