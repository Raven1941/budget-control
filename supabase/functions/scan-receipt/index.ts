// Supabase Edge Function: scan-receipt
// Reads a receipt photo or PDF invoice that the app uploaded to the private "receipts" bucket,
// asks Google Gemini (free tier) to pull out the store, date, totals and items, and returns JSON.
// Nothing is saved here: the app shows the result to the user, who checks it and saves.
//
// It also handles { action: 'join' }: joining a family from an invite link with name + email + password
// (needs migration 0006). That part uses the service role key, which Supabase gives every Edge Function.
//
// Setup (once): Supabase Dashboard -> Edge Functions -> Deploy a new function -> Via editor,
// name it  scan-receipt , paste this file, Deploy. Then Edge Functions -> Secrets -> add
// GEMINI_API_KEY (from https://aistudio.google.com/api-keys). Optional: GEMINI_MODEL.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { GoogleGenAI } from 'npm:@google/genai@3.8.0'

const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const num = { type: ['number', 'null'] }
const str = { type: ['string', 'null'] }
const SCHEMA = {
  type: 'object',
  properties: {
    doc_type: { type: 'string', enum: ['receipt', 'invoice', 'other'] },
    merchant: { ...str, description: 'Store or company name as people call it, e.g. "Sobeys", "Costco", "Nova Scotia Power"' },
    address: { ...str, description: 'Store street address and city, one line' },
    purchase_date: { ...str, description: 'Date of purchase (receipt) or bill date (invoice), YYYY-MM-DD' },
    purchase_time: { ...str, description: 'HH:MM, 24-hour' },
    currency: { type: ['string', 'null'], enum: ['CAD', 'USD', 'UAH', null] },
    subtotal: num,
    tax: { ...num, description: 'All taxes added together (HST, GST, PST, НДС)' },
    total: { ...num, description: 'Amount actually paid / amount due' },
    payment_method: { ...str, description: 'visa, mastercard, amex, debit, cash, or other' },
    card_last4: { ...str, description: 'Last 4 digits of the card if printed' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' }, quantity: num, unit_price: num, total: num,
          category: { ...str, description: 'Category of this item from the list given, exactly as written' },
        },
        required: ['name', 'quantity', 'unit_price', 'total', 'category'],
      },
    },
    category_hint: { ...str, description: 'Best matching category from the list given, exactly as written, or null' },
    language: { type: ['string', 'null'], enum: ['en', 'ru', 'uk', 'fr', 'other', null] },
  },
  required: ['doc_type', 'merchant', 'address', 'purchase_date', 'purchase_time', 'currency', 'subtotal', 'tax', 'total',
    'payment_method', 'card_last4', 'items', 'category_hint', 'language'],
}

function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

type JoinBody = { action: 'join'; code?: string; email?: string; password?: string; name?: string; lang?: string }

/** Join from an invite link: create the account (or give an empty, passwordless account its password)
 *  and send the join request. The family owner still approves it. */
async function join(b: JoinBody): Promise<Response> {
  const code = (b.code ?? '').trim(), email = (b.email ?? '').trim().toLowerCase()
  const password = b.password ?? '', name = (b.name ?? '').trim(), lang = b.lang === 'ru' ? 'ru' : 'en'
  if (!code || !/^\S+@\S+\.\S+$/.test(email) || !name) return reply({ error: 'bad_request' }, 400)
  if (password.length < 8) return reply({ error: 'password' }, 400)
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!service) return reply({ error: 'server' }, 500)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, service, { auth: { persistSession: false, autoRefreshToken: false } })

  const chk = await admin.rpc('invite_signup_check', { p_code: code, p_email: email })
  if (chk.error) return reply({ error: /function|schema cache/i.test(chk.error.message) ? 'needs_migration_6' : 'server', detail: chk.error.message }, 500)
  const c = chk.data as { error?: string; invite_id: string; user_id: string | null; has_password: boolean; is_member: boolean }
  if (c.error) return reply({ error: c.error }, 400) // 'invite' | 'email'

  let userId = c.user_id
  if (!userId) {
    const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } })
    if (r.error || !r.data.user) return reply({ error: 'server', detail: r.error?.message }, 500)
    userId = r.data.user.id
  } else if (c.has_password || c.is_member) {
    // A real account already exists: never change its password from here. They sign in normally.
    return reply({ error: 'account_exists' }, 409)
  } else {
    // Account made earlier by an email link/code, never finished: give it this password.
    const r = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true })
    if (r.error) return reply({ error: 'server', detail: r.error.message }, 500)
  }
  const jr = await admin.rpc('invite_signup_request', { p_invite: c.invite_id, p_user: userId, p_name: name, p_language: lang })
  if (jr.error) return reply({ error: 'server', detail: jr.error.message }, 500)
  return reply({ ok: true })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'method' }, 405)

  let raw: Record<string, unknown>
  try { raw = await req.json() } catch { return reply({ error: 'bad_request' }, 400) }
  if (raw.action === 'join') return join(raw as JoinBody)

  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) return reply({ error: 'no_key' }, 500)

  // Act as the signed-in user, so storage rules decide which files can be read.
  const key = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || ''
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: user } = await sb.auth.getUser()
  if (!user?.user) return reply({ error: 'auth' }, 401)

  const body = raw as { path?: string; categories?: string[] }
  if (!body.path) return reply({ error: 'bad_request' }, 400)

  const file = await sb.storage.from('receipts').download(body.path)
  if (file.error || !file.data) return reply({ error: 'file' }, 404)
  const mime = file.data.type || (body.path.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
  const data = toBase64(new Uint8Array(await file.data.arrayBuffer()))
  const cats = (body.categories ?? []).slice(0, 60).join(', ')

  const prompt = `Read this ${mime === 'application/pdf' ? 'document' : 'photo'}. It is a shop receipt or a bill/invoice, in English, Russian, Ukrainian or French, usually from Canada (Nova Scotia).
Fill every field of the JSON schema from what is printed. Use null when something is not printed or unreadable; never invent values.
Amounts are plain numbers (12.34), positive. Dates as YYYY-MM-DD; Canadian receipts often print MM/DD/YY.
items: each purchased line (skip totals, taxes, payments, change, savings lines), at most 60.
Allowed categories: ${cats || 'Groceries, Household, Eating out, Transport and fuel, Health and pharmacy, Utilities, Other'}.
category_hint is the category of most of the bill; each item's category is the one that fits that item (e.g. food -> Groceries, soap -> Household), both from the allowed list.
items total is the line amount after any discount on that line.`

  // Try the chosen model first, then lighter free-tier models if it is busy, missing or over quota.
  const models = [...new Set([MODEL, 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])]
  const ai = new GoogleGenAI({ apiKey })
  let last = ''
  for (const model of models) {
    try {
      const r = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: mime, data } }] }],
        config: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, temperature: 0 },
      })
      const text = (r.text ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
      return reply({ result: JSON.parse(text || '{}'), model })
    } catch (e) {
      last = String((e as Error)?.message ?? e)
      console.error('scan failed on', model, last.slice(0, 500))
    }
  }
  if (/429|quota|rate|RESOURCE_EXHAUSTED/i.test(last)) return reply({ error: 'quota', detail: last.slice(0, 300) }, 429)
  if (/API key|API_KEY|PERMISSION_DENIED|401|403/i.test(last)) return reply({ error: 'bad_key', detail: last.slice(0, 300) }, 502)
  return reply({ error: 'ai', detail: last.slice(0, 300) }, 502)
})
