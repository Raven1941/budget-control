// Supabase Edge Function: send-alerts
// Sends phone push notifications: a bill is due soon, a budget is almost used or over, a large expense.
// The rules are in the database (migration 0009, function alerts_due); each alert is sent once (notify_log).
//
// Called in three ways:
//   1. by the 15-minute timer from migration 0009, with the header x-cron-secret: sends all due alerts;
//   2. by the app, signed in, with { action: 'init' }: makes the push key pair the first time, returns the public key;
//   3. by the app, signed in, with { action: 'test' }: sends a test notification to your own phones.
//
// Setup (once): deploy this function with "Verify JWT" OFF (the timer has no sign-in; this file checks it itself).
// No secrets to add: the push keys are made on the first run and kept in the database table push_config.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

interface Due { user_id: string; key: string; kind: string; subject: string; amount: number; currency: string; due: string; pct: number | null; url: string; lang: string }
interface Sub { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }

const money = (n: number, cur: string, lang: string) =>
  new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-CA', { style: 'currency', currency: cur || 'CAD' }).format(Number(n))
const day = (d: string, lang: string) =>
  new Date(d + 'T12:00').toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short' })

/** Same wording as the app (src/lib/alertText.ts). */
function text(a: Due, today: string): { title: string; body: string } {
  const ru = a.lang === 'ru'
  const m = money(a.amount, a.currency, a.lang)
  if (a.kind === 'bill') {
    const when = a.due < today ? (ru ? 'просрочен' : 'overdue') : a.due === today ? (ru ? 'сегодня' : 'today')
      : (ru ? `до ${day(a.due, a.lang)}` : `on ${day(a.due, a.lang)}`)
    return { title: ru ? `Платёж ${when}: ${a.subject}` : `Bill due ${when}: ${a.subject}`, body: m }
  }
  if (a.kind === 'budget_over') return { title: ru ? `${a.subject}: бюджет превышен` : `${a.subject}: over budget`, body: ru ? `Больше на ${m} (${a.pct}%)` : `Over by ${m} (${a.pct}%)` }
  if (a.kind === 'budget_warn') return { title: ru ? `${a.subject}: использовано ${a.pct}% бюджета` : `${a.subject}: ${a.pct}% of budget used`, body: ru ? `Осталось ${m} в этом месяце` : `${m} left this month` }
  return { title: ru ? `Крупная покупка: ${a.subject || '—'}` : `Large expense: ${a.subject || '—'}`, body: `${m} · ${day(a.due, a.lang)}` }
}

async function keys(admin: SupabaseClient) {
  let r = await admin.from('push_config').select('public_key,private_key,subject').eq('id', 1).maybeSingle()
  if (r.error) throw new Error(r.error.message)
  if (!r.data) {
    const k = webpush.generateVAPIDKeys()
    await admin.from('push_config').upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true })
    r = await admin.from('push_config').select('public_key,private_key,subject').eq('id', 1).maybeSingle()
    if (r.error || !r.data) throw new Error(r.error?.message ?? 'no keys')
  }
  webpush.setVapidDetails(r.data.subject, r.data.public_key, r.data.private_key)
  return r.data.public_key as string
}

/** Send to every phone of the user; phones that unsubscribed are removed. Returns how many got it. */
async function sendTo(admin: SupabaseClient, subs: Sub[], payload: unknown): Promise<number> {
  let ok = 0
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24 })
      ok++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push failed', code, (e as Error).message)
    }
  }
  return ok
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
  const body = await req.json().catch(() => ({})) as { action?: string }

  // ---- called by the app (signed in) ----
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (body.action === 'init' || body.action === 'test') {
    const u = await admin.auth.getUser(token)
    if (u.error || !u.data.user) return reply({ error: 'not_signed_in' }, 401)
    try {
      const publicKey = await keys(admin)
      if (body.action === 'init') return reply({ publicKey })
      const subs = await admin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').eq('user_id', u.data.user.id)
      if (subs.error) return reply({ error: 'needs_migration_9', detail: subs.error.message }, 500)
      const prefs = await admin.from('notify_prefs').select('lang').eq('user_id', u.data.user.id).maybeSingle()
      const ru = prefs.data?.lang === 'ru'
      const sent = await sendTo(admin, subs.data as Sub[], { title: ru ? 'Уведомления включены' : 'Notifications are on', body: ru ? 'Так будут выглядеть напоминания о счетах и бюджете.' : 'This is how bill and budget reminders will look.', url: '/alerts', tag: 'test' })
      return reply({ sent, phones: subs.data.length })
    } catch (e) {
      return reply({ error: 'server', detail: (e as Error).message }, 500)
    }
  }

  // ---- called by the timer ----
  const secret = req.headers.get('x-cron-secret') ?? ''
  const okSecret = await admin.rpc('alerts_secret_ok', { p_secret: secret })
  if (okSecret.error) return reply({ error: 'needs_migration_9', detail: okSecret.error.message }, 500)
  if (okSecret.data !== true) return reply({ error: 'forbidden' }, 403)

  try {
    await keys(admin)
    const due = await admin.rpc('alerts_due')
    if (due.error) throw new Error(due.error.message)
    const list = due.data as Due[]
    if (!list.length) return reply({ alerts: 0, sent: 0 })
    const users = [...new Set(list.map((a) => a.user_id))]
    const subs = await admin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id', users)
    if (subs.error) throw new Error(subs.error.message)
    let sent = 0
    for (const a of list) {
      // claim the alert first, so two runs at the same time never send it twice
      const claim = await admin.from('notify_log').upsert({ user_id: a.user_id, key: a.key }, { onConflict: 'user_id,key', ignoreDuplicates: true }).select('key')
      if (claim.error) throw new Error(claim.error.message)
      if (!claim.data?.length) continue
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Halifax' })
      const { title, body: msg } = text(a, today)
      sent += await sendTo(admin, (subs.data as Sub[]).filter((s) => s.user_id === a.user_id), { title, body: msg, url: a.url, tag: a.key })
    }
    return reply({ alerts: list.length, sent })
  } catch (e) {
    return reply({ error: 'server', detail: (e as Error).message }, 500)
  }
})
