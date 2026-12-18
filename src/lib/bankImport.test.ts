import { describe, expect, it } from 'vitest'
import { findExisting, idFromRef, parseAlerts, parseDate, parseMoney, parseStatementCsv, readCsv } from './bankImport'

const TODAY = '2026-12-18'

describe('parseDate', () => {
  it('reads common bank forms', () => {
    expect(parseDate('2026-12-07', TODAY)).toBe('2026-12-07')
    expect(parseDate('2026/12/07', TODAY)).toBe('2026-12-07')
    expect(parseDate('12/07/2026', TODAY)).toBe('2026-12-07')
    expect(parseDate('on Dec 7, 2026 at 3:14 PM', TODAY)).toBe('2026-12-07')
    expect(parseDate('7 дек. 2026', TODAY)).toBe('2026-12-07')
  })
  it('puts a date without year in the past', () => {
    expect(parseDate('Dec 30', '2027-01-02')).toBe('2026-12-30')
    expect(parseDate('Dec 7', TODAY)).toBe('2026-12-07')
  })
})

describe('parseMoney', () => {
  it('reads amounts', () => {
    expect(parseMoney('$1,234.56')).toBe(1234.56)
    expect(parseMoney('-45.00')).toBe(-45)
    expect(parseMoney('(12.50)')).toBe(-12.5)
    expect(parseMoney('12,50')).toBe(12.5)
    expect(parseMoney('SOBEYS')).toBeNull()
  })
})

describe('parseAlerts', () => {
  it('reads a credit card purchase alert', () => {
    const [r] = parseAlerts('CIBC Alert: A purchase of $96.32 was made on your CIBC Visa card ending in 1234 at SOBEYS #712 on Dec 7, 2026.', TODAY)
    expect(r).toMatchObject({ amount: 96.32, last4: '1234', merchant: 'SOBEYS #712', txn_date: '2026-12-07', direction: 'expense', isPayment: false })
  })
  it('reads several pasted SMS alerts and a deposit', () => {
    const rows = parseAlerts('CIBC: $72.10 at IRVING OIL on card *1234\nCIBC: A deposit of $4,225.00 was made to account ending 5678', TODAY)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ amount: 72.1, merchant: 'IRVING OIL', last4: '1234', txn_date: TODAY })
    expect(rows[1]).toMatchObject({ amount: 4225, direction: 'income', last4: '5678' })
  })
  it('gives the same text the same ref', () => {
    const a = parseAlerts('CIBC: $5.00 at TIM HORTONS', TODAY)[0]
    const b = parseAlerts('CIBC:  $5.00 at TIM HORTONS ', TODAY)[0]
    expect(a.ref).toBe(b.ref)
  })
  it('skips text without an amount', () => {
    expect(parseAlerts('Your statement is ready.', TODAY)).toEqual([])
  })
})

describe('CSV', () => {
  it('reads quotes and commas', () => {
    expect(readCsv('a,"b, c","d ""e"""\n1,2,3')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']])
  })
  it('reads a CIBC credit card file', () => {
    const csv = '2026-12-07,"SOBEYS #712 HALIFAX NS",96.32,,4500********1234\n2026-12-05,"PAYMENT THANK YOU/PAIEMENT MERCI",,250.00,4500********1234\n2026-12-04,"AMAZON.CA REFUND",,19.99,4500********1234\n'
    const rows = parseStatementCsv(csv, TODAY)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ txn_date: '2026-12-07', amount: 96.32, direction: 'expense', merchant: 'SOBEYS #712 HALIFAX NS', last4: '1234' })
    expect(rows[1]).toMatchObject({ amount: 250, isPayment: true })
    expect(rows[2]).toMatchObject({ amount: 19.99, direction: 'income' })
  })
  it('reads a chequing file and a file with a header and one signed amount', () => {
    expect(parseStatementCsv('2026-12-01,"Point of Sale - Interac RETAIL PURCHASE COSTCO",214.67,\n2026-12-05,"Payroll Deposit ACME",,4225.00', TODAY)
      .map((r) => [r.direction, r.amount])).toEqual([['expense', 214.67], ['income', 4225]])
    expect(parseStatementCsv('Date,Description,Amount\n12/07/2026,Sobeys,-96.32\n12/08/2026,Refund,5.00', TODAY)
      .map((r) => [r.txn_date, r.direction, r.amount])).toEqual([['2026-12-07', 'expense', 96.32], ['2026-12-08', 'income', 5]])
  })
  it('keeps two identical lines on one day apart', () => {
    const rows = parseStatementCsv('2026-12-07,TIM HORTONS,2.50,\n2026-12-07,TIM HORTONS,2.50,', TODAY)
    expect(rows).toHaveLength(2)
    expect(rows[0].ref).not.toBe(rows[1].ref)
  })
})

describe('findExisting', () => {
  const row = parseStatementCsv('2026-12-07,SOBEYS,96.32,', TODAY)[0]
  it('finds an entry already typed by hand within 3 days', () => {
    const tx = { id: 't1', account_id: 'a1', to_account_id: null, amount: 96.32, txn_date: '2026-12-06', direction: 'expense' as const, external_ref: null }
    expect(findExisting(row, 'a1', [tx])?.tx.id).toBe('t1')
    expect(findExisting(row, 'a2', [tx])).toBeNull()
    expect(findExisting(row, 'a1', [tx], new Set(['t1']))).toBeNull()
  })
  it('finds an earlier import by ref', () => {
    const tx = { id: 't2', account_id: 'a1', to_account_id: null, amount: 1, txn_date: '2020-01-01', direction: 'expense' as const, external_ref: `a1:${row.ref}` }
    expect(findExisting(row, 'a1', [tx])).toMatchObject({ sameRef: true })
  })
})

describe('idFromRef', () => {
  it('makes the same UUID for the same line', async () => {
    const a = await idFromRef('h1', 'csv:x'), b = await idFromRef('h1', 'csv:x'), c = await idFromRef('h1', 'csv:y')
    expect(a).toBe(b); expect(a).not.toBe(c)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
