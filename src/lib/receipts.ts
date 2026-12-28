import { parseAmount } from './split'
import type { Account, Category, Currency, Receipt, ReceiptItem, ScanResult, Transaction } from './types'

const n = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const x = typeof v === 'number' ? v : parseAmount(String(v).replace(/[^\d.,-]/g, ''))
  return Number.isFinite(x) ? Math.round(Math.abs(x) * 100) / 100 : null
}
const s = (v: unknown, max = 120): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** Clean whatever the AI returned so the form only ever sees valid values. */
export function normalizeScan(raw: unknown): ScanResult {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const date = s(r.purchase_date, 10)
  const time = s(r.purchase_time, 5)
  const cur = s(r.currency, 3)?.toUpperCase()
  const last4 = s(r.card_last4, 20)?.replace(/\D/g, '').slice(-4)
  const items: ReceiptItem[] = Array.isArray(r.items)
    ? r.items.slice(0, 100).map((i) => {
        const o = (i && typeof i === 'object' ? i : {}) as Record<string, unknown>
        return { name: s(o.name, 80) ?? '', quantity: n(o.quantity), unit_price: n(o.unit_price), total: n(o.total), category: s(o.category, 60) }
      }).filter((i) => i.name)
    : []
  return {
    doc_type: r.doc_type === 'invoice' || r.doc_type === 'other' ? r.doc_type : 'receipt',
    merchant: s(r.merchant, 80),
    address: s(r.address, 160),
    purchase_date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : null,
    purchase_time: time && /^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, '0') : null,
    currency: cur === 'CAD' || cur === 'USD' || cur === 'UAH' ? (cur as Currency) : null,
    subtotal: n(r.subtotal),
    tax: n(r.tax),
    total: n(r.total),
    payment_method: s(r.payment_method, 30)?.toLowerCase() ?? null,
    card_last4: last4 && last4.length === 4 ? last4 : null,
    items,
    category_hint: s(r.category_hint, 60),
    language: s(r.language, 10),
  }
}

/** Category whose English or Russian name matches the AI's hint. */
export function categoryFromHint(hint: string | null, categories: Category[]): string | null {
  if (!hint) return null
  const h = hint.toLowerCase()
  const c = categories.find((x) => !x.archived && x.kind !== 'income' && (x.name_en.toLowerCase() === h || x.name_ru.toLowerCase() === h))
    ?? categories.find((x) => !x.archived && x.kind !== 'income' && (x.name_en.toLowerCase().includes(h) || h.includes(x.name_en.toLowerCase())))
  return c?.id ?? null
}

/** Account whose last 4 digits match the card on the receipt. */
export function accountFromLast4(last4: string | null, accounts: Account[]): string | null {
  if (!last4) return null
  return accounts.find((a) => !a.archived && a.last4 === last4)?.id ?? null
}

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000
const words = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter((w) => w.length > 2)

/**
 * An existing expense that is probably this receipt (e.g. imported from a CIBC alert):
 * same amount (±1 cent) within 3 days; a matching merchant word breaks ties. Already-linked transactions are skipped.
 */
export function findMatchingTransaction(scan: { total: number | null; purchase_date: string | null; merchant: string | null }, txns: Transaction[], linked: Set<string>): Transaction | null {
  if (scan.total == null) return null
  const date = scan.purchase_date
  const mw = new Set(words(scan.merchant ?? ''))
  const cands = txns.filter((t) => t.direction === 'expense' && !linked.has(t.id) && Math.abs(t.amount - scan.total!) <= 0.01 && (!date || days(t.txn_date, date) <= 3))
  const score = (t: Transaction) => (words(t.merchant ?? '').some((w) => mw.has(w)) ? 10 : 0) - (date ? days(t.txn_date, date) : 0)
  return cands.sort((a, b) => score(b) - score(a))[0] ?? null
}

/** Search across store, address, items, note, amount and date. */
export function receiptMatches(r: Receipt, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const hay = [r.merchant, r.address, r.note, r.purchase_date, r.total?.toFixed(2), r.payment_method, r.card_last4, ...r.items.map((i) => i.name)]
    .filter(Boolean).join(' ').toLowerCase()
  return needle.split(/\s+/).every((w) => hay.includes(w.replace(',', '.')))
}

/** Shrink a phone photo to about 1600 px / JPEG so it uploads fast and fits the free storage. PDFs pass through. */
export async function prepareFile(file: File): Promise<{ blob: Blob; type: string }> {
  if (file.type === 'application/pdf') return { blob: file, type: 'application/pdf' }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.82))
    return blob ? { blob, type: 'image/jpeg' } : { blob: file, type: file.type || 'image/jpeg' }
  } catch {
    return { blob: file, type: file.type || 'image/jpeg' }
  } finally {
    URL.revokeObjectURL(url)
  }
}
