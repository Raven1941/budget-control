import type { Account, Category, Member, Transaction } from './types'

const esc = (v: string | number | null | undefined) => {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Build a CSV (Excel-friendly, with BOM) of the given transactions. */
export function transactionsCsv(rows: Transaction[], ctx: { accounts: Account[]; categories: Category[]; members: Member[]; lang: 'en' | 'ru' }): string {
  const acc = new Map(ctx.accounts.map((a) => [a.id, a]))
  const cat = new Map(ctx.categories.map((c) => [c.id, c]))
  const mem = new Map(ctx.members.map((m) => [m.user_id, m.display_name]))
  const head = ['Date', 'Type', 'Merchant', 'Category', 'Account', 'To account', 'Amount', 'Currency', 'Amount CAD', 'Who', 'Source', 'Status', 'Note']
  const lines = [head.join(',')]
  for (const t of rows) {
    const c = t.category_id ? cat.get(t.category_id) : undefined
    const signed = t.direction === 'expense' ? -t.amount : t.amount
    lines.push([
      t.txn_date, t.direction, t.merchant, c ? (ctx.lang === 'ru' ? c.name_ru : c.name_en) : '',
      acc.get(t.account_id)?.name, t.to_account_id ? acc.get(t.to_account_id)?.name : '',
      signed.toFixed(2), t.currency, (signed * (t.fx_rate || 1)).toFixed(2),
      t.member_user_id ? mem.get(t.member_user_id) : '', t.source, t.status, t.note,
    ].map(esc).join(','))
  }
  return '﻿' + lines.join('\r\n') + '\r\n'
}

export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
