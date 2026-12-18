/**
 * Read CIBC transaction alerts (email or SMS text) and CIBC "Download transactions" CSV files into rows
 * for the To review list. Built to be forgiving: bank wording changes, so it looks for an amount, a card's
 * last 4 digits, a merchant and a date wherever they are.
 */
import type { Direction, Transaction } from './types'

export interface ImportRow {
  txn_date: string          // YYYY-MM-DD
  amount: number            // always > 0
  direction: Direction      // expense or income (debt payments are flagged, not guessed)
  merchant: string
  last4: string | null
  ref: string               // stable key for this bank line (same line → same ref)
  isPayment: boolean        // looks like a credit card / LOC payment ("PAYMENT THANK YOU")
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  янв: 1, фев: 2, мар: 3, апр: 4, мая: 5, май: 5, июн: 6, июл: 7, авг: 8, сен: 9, окт: 10, ноя: 11, дек: 12,
}
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null)

/** A date in any common bank form, or null. `today` decides the year when the text has none. */
export function parseDate(s: string, today: string): string | null {
  const t = s.trim()
  let m = t.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/)           // MM/DD/YYYY (North American)
  if (m) return +m[1] > 12 ? iso(+m[3], +m[2], +m[1]) : iso(+m[3], +m[1], +m[2])
  m = t.match(/\b([A-Za-zА-Яа-яё]{3})[A-Za-zА-Яа-яё]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/)   // Dec 7, 2026
  if (m && MONTHS[m[1].toLowerCase()]) return withYear(MONTHS[m[1].toLowerCase()], +m[2], m[3], today)
  m = t.match(/\b(\d{1,2})\s+([A-Za-zА-Яа-яё]{3})[A-Za-zА-Яа-яё]*\.?,?\s*(\d{4})?/)                  // 7 Dec 2026 / 7 дек.
  if (m && MONTHS[m[2].toLowerCase()]) return withYear(MONTHS[m[2].toLowerCase()], +m[1], m[3], today)
  return null
}
function withYear(mo: number, d: number, y: string | undefined, today: string) {
  if (y) return iso(+y, mo, d)
  let year = +today.slice(0, 4)
  const guess = iso(year, mo, d)
  if (guess && guess > today) year -= 1                       // "Dec 30" read on Jan 2 is last year
  return iso(year, mo, d)
}

/** "1,234.56" / "$1 234,56" / "-45.00" / "(45.00)" → number, or null. */
export function parseMoney(s: string): number | null {
  let t = s.trim().replace(/[\s\u00a0$]|CAD|USD/gi, '')
  if (!t) return null
  let neg = false
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1) }
  if (t.startsWith('-')) { neg = true; t = t.slice(1) }
  if (/^\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(t) || /^\d+(\.\d{1,2})?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^\d+(,\d{1,2})$/.test(t)) t = t.replace(',', '.')
  else return null
  const n = Number(t)
  return Number.isFinite(n) ? (neg ? -n : n) : null
}

const PAYMENT = /payment\s*(-\s*)?thank|paiement|payment received|pmt rec/i
const INCOME = /\b(deposit|deposited|received|credited|refund|e-?transfer (from|received)|payroll|direct dep)/i

/** Short, stable text key (FNV-1a, 2×32 bit). */
export function hashKey(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0
    b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) >>> 0
  }
  return a.toString(36) + b.toString(36)
}
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()
const cleanMerchant = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s:–-]+|[\s.,;:–-]+$/g, '').slice(0, 80)

// ---------- Alerts (email body or SMS text) ----------

/** Split a paste of several alerts: blank lines, or a new line that starts with "CIBC". */
function splitAlerts(text: string): string[] {
  return text.replace(/\r/g, '').split(/\n\s*\n|\n(?=CIBC\b)/).map((x) => x.trim()).filter(Boolean)
}

export function parseAlerts(text: string, today: string): ImportRow[] {
  const out: ImportRow[] = []
  for (const chunk of splitAlerts(text)) {
    const one = chunk.replace(/\s+/g, ' ')
    const am = one.match(/(?:\$\s?|CAD\s?)(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2})?)/i) ?? one.match(/\b(\d+\.\d{2})\b/)
    if (!am) continue
    const amount = parseMoney(am[1])
    if (!amount || amount <= 0) continue
    const l4 = one.match(/(?:ending(?: in)?|card|account|acct|\*{1,}|•+|x{2,})\s*(?:no\.?|number|#)?\s*[*•x]*\s*(\d{4})\b/i)
    const at = one.match(/\b(?:at|from|to|@)\s+([A-Z0-9][^.,;\n]*?)(?=\s+(?:on|for|was|has|in the amount)\b|[.,;]|$)/)
      ?? one.match(/(?:merchant|description|where)\s*:\s*([^.;\n]+)/i)
    const merchant = cleanMerchant(at?.[1] ?? '') || 'CIBC'
    const date = parseDate(one, today) ?? today
    const isPayment = PAYMENT.test(one)
    out.push({
      txn_date: date, amount, merchant, last4: l4?.[1] ?? null, isPayment,
      direction: !isPayment && INCOME.test(one) ? 'income' : 'expense',
      ref: 'alert:' + hashKey(norm(one)),
    })
  }
  return out
}

// ---------- CSV statements ----------

/** RFC-4180-style CSV reader (quotes, commas or semicolons). */
export function readCsv(text: string): string[][] {
  const t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const firstLine = t.split('\n', 1)[0]
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c
    } else if (c === '"') q = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

/**
 * CIBC CSV: no header; date, description, money out, money in, and on credit cards the masked card number.
 * Other layouts work too: a header row is skipped, a single signed amount column is read as − out / + in.
 */
export function parseStatementCsv(text: string, today: string): ImportRow[] {
  const out: ImportRow[] = []
  const seen = new Map<string, number>()
  for (const r of readCsv(text)) {
    const di = r.findIndex((c) => c.trim().length <= 20 && /\d/.test(c) && parseDate(c, today) != null)
    if (di < 0) continue                                        // header or junk line
    const date = parseDate(r[di], today)!
    const rest = r.slice(di + 1)
    const card = rest.find((c) => /^[\dX*•\s-]{12,}$/i.test(c.trim()) && /[X*•]/i.test(c))
    const descI = rest.findIndex((c) => c.trim() && parseMoney(c) == null && c !== card)
    if (descI < 0) continue
    const desc = cleanMerchant(rest[descI])
    const nums = rest.slice(descI + 1).filter((c) => c !== card).map((c) => (c.trim() ? parseMoney(c) : 0))
    if (nums.some((n) => n == null) || nums.length === 0) continue
    let amount: number, direction: Direction
    if (nums.length >= 2) {
      const [debit, credit] = nums as number[]
      if (Math.abs(debit) > 0) { amount = Math.abs(debit); direction = 'expense' } else { amount = Math.abs(credit); direction = 'income' }
    } else {
      const v = nums[0] as number
      amount = Math.abs(v); direction = v < 0 ? 'expense' : 'income'
    }
    if (!(amount > 0)) continue
    const isPayment = PAYMENT.test(desc)
    const base = `csv:${date}|${amount.toFixed(2)}|${direction}|${norm(desc)}`
    const n = (seen.get(base) ?? 0) + 1                          // two identical lines on one day stay two
    seen.set(base, n)
    out.push({
      txn_date: date, amount, direction: isPayment ? 'expense' : direction, merchant: desc,
      last4: card ? card.replace(/\D/g, '').slice(-4) || null : null, isPayment,
      ref: 'csv:' + hashKey(`${base}|${n}`),
    })
  }
  return out
}

// ---------- Matching against what is already in the app ----------

const days = (a: string, b: string) => Math.abs(Date.parse(a + 'T12:00Z') - Date.parse(b + 'T12:00Z')) / 86_400_000

/** The existing entry this bank line already is (same ref, or same account + amount within 3 days). */
export function findExisting(row: ImportRow, accountId: string, existing: Pick<Transaction, 'id' | 'account_id' | 'to_account_id' | 'amount' | 'txn_date' | 'direction' | 'external_ref'>[], taken = new Set<string>()) {
  const fullRef = `${accountId}:${row.ref}`
  const byRef = existing.find((x) => x.external_ref === fullRef)
  if (byRef) return { tx: byRef, sameRef: true }
  const near = existing.find((x) => !taken.has(x.id)
    && (x.account_id === accountId || (row.isPayment && x.to_account_id === accountId))
    && Math.abs(x.amount - row.amount) < 0.005 && days(x.txn_date, row.txn_date) <= 3)
  return near ? { tx: near, sameRef: false } : null
}

/** A UUID made from text: the same bank line always gets the same id, so a second import is ignored. */
export async function idFromRef(householdKey: string, ref: string): Promise<string> {
  const data = new TextEncoder().encode(`${householdKey}|${ref}`)
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', data)).slice(0, 16)
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80     // version 5 style, RFC 4122 variant
  const x = [...h].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}
