import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseStore'
import { useI18n } from '../lib/i18n'
import { Field } from '../components/ui'

export function Login() {
  const { t, lang, setLang } = useI18n()
  const [method, setMethod] = useState<'password' | 'code'>('password')
  const [signUp, setSignUp] = useState(false)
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
        <div className="muted">{signUp ? t('createAccount') : t('signIn')}</div>
      </div>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={method === 'password'} className={method === 'password' ? 'on' : ''} onClick={() => setMethod('password')}>{t('byPassword')}</button>
        <button type="button" role="tab" aria-selected={method === 'code'} className={method === 'code' ? 'on' : ''} onClick={() => { setMethod('code'); setSignUp(false) }}>{t('byCode')}</button>
      </div>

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
  const [name, setName] = useState('')
  const [family, setFamily] = useState('')
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.rpc('create_household', { p_name: family || 'Family', p_display_name: name, p_language: lang })
    if (error) setErr(error.message); else onDone()
  }
  return (
    <form className="page narrow" onSubmit={submit}>
      <div className="auth-hero"><img src="/favicon.svg" alt="" width={64} height={64} style={{ borderRadius: 20 }} /><h1>{t('createHousehold')}</h1></div>
      <Field label={t('yourName')}><input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t('householdName')}><input value={family} onChange={(e) => setFamily(e.target.value)} /></Field>
      {err && <p className="error" role="alert">{err}</p>}
      <button type="submit" className="btn primary lg">{t('create')}</button>
    </form>
  )
}
