import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseStore'
import { useI18n } from '../lib/i18n'
import { Field } from '../components/ui'

export function Login() {
  const { t, lang, setLang } = useI18n()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } })
    if (error) setErr(error.message); else setSent(true)
  }
  return (
    <form className="page narrow" onSubmit={submit}>
      <div className="row-between"><h1>{t('appName')}</h1>
        <button type="button" className="btn sm" onClick={() => setLang(lang === 'en' ? 'ru' : 'en')}>{lang === 'en' ? 'RU' : 'EN'}</button></div>
      <h2>{t('signIn')}</h2>
      {sent ? <p className="note">{t('linkSent')}</p> : <>
        <Field label={t('email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="submit" className="btn primary lg">{t('sendLink')}</button>
      </>}
    </form>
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
      <h1>{t('createHousehold')}</h1>
      <Field label={t('yourName')}><input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t('householdName')}><input value={family} onChange={(e) => setFamily(e.target.value)} /></Field>
      {err && <p className="error" role="alert">{err}</p>}
      <button type="submit" className="btn primary lg">{t('create')}</button>
    </form>
  )
}
