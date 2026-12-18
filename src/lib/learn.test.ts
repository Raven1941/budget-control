import { describe, it, expect } from 'vitest'
import { knownMerchants, merchantKey, reviewFits, ruleMatches, ruleToLearn, ruleUses, suggestFor } from './learn'
import type { Transaction } from './types'

const tx = (merchant: string, category_id: string | null, o: Partial<Transaction> = {}): Transaction => ({
  id: Math.random().toString(36).slice(2), account_id: 'a', direction: 'expense', to_account_id: null, category_id, member_user_id: null,
  txn_date: '2026-12-01', amount: 10, currency: 'CAD', fx_rate: 1, merchant, note: null, source: 'manual', status: 'confirmed', ...o,
})

describe('merchantKey', () => {
  it('turns bank text and typed text into the same key', () => {
    expect(merchantKey('SOBEYS #622 BEDFORD NS')).toBe('sobeys')
    expect(merchantKey('Sobeys ')).toBe('sobeys')
    expect(merchantKey('SQ *TIM HORTONS 1234')).toBe('tim hortons')
    expect(merchantKey('COSTCO WHOLESALE W548')).toBe('costco wholesale')
    expect(merchantKey('IRVING OIL 12345 HALIFAX NS')).toBe('irving oil')
    expect(merchantKey('Real Atlantic Superstore')).toBe('real atlantic superstore')
    expect(merchantKey('Лотерея ')).toBe('лотерея')
    expect(merchantKey('Shopper’s Drug Mart')).toBe('shoppers drug mart')
    expect(merchantKey('POS PURCHASE  WALMART STORE #3045')).toBe('walmart store')
    expect(merchantKey('')).toBe('')
    expect(merchantKey('#')).toBe('')
  })
})

describe('suggestFor', () => {
  const rules = [{ pattern: 'sushi island', category_id: 'eat' }, { pattern: 'costco', category_id: 'groc' }, { pattern: 'costco gas', category_id: 'fuel' }]
  it('uses the longest rule that fits', () => {
    expect(suggestFor('Sushi island доставка', rules)?.category_id).toBe('eat')
    expect(suggestFor('COSTCO GAS #548', rules)?.category_id).toBe('fuel')
    expect(suggestFor('COSTCO WHOLESALE W548', rules)).toMatchObject({ category_id: 'groc', from: 'rule' })
    expect(ruleMatches('costco', 'Costcoville')).toBe(true)
    expect(ruleMatches('art', 'Walmart')).toBe(false)
  })
  it('falls back to the category used most for this merchant', () => {
    const h = [tx('Sobeys', 'groc'), tx('SOBEYS #622 BEDFORD NS', 'groc'), tx('Sobeys ', 'home'), tx('Sobeys', 'x', { status: 'review' })]
    expect(suggestFor('SOBEYS #12 HALIFAX', [], h)).toMatchObject({ category_id: 'groc', from: 'history', uses: 2 })
    expect(suggestFor('Shell Canada', [], h)).toBeNull()
    expect(suggestFor('Lottery ticket', [], [tx('Lottery', 'fun')])).toMatchObject({ category_id: 'fun', pattern: 'lottery' })
  })
  it('learns only what is new', () => {
    expect(ruleToLearn('Costco #1', 'groc', rules)).toBeNull()
    expect(ruleToLearn('Costco #1', 'home', rules)).toEqual({ pattern: 'costco', category_id: 'home' })
    expect(ruleToLearn('Sobeys', 'groc', rules)).toEqual({ pattern: 'sobeys', category_id: 'groc' })
    expect(ruleToLearn('', 'groc', rules)).toBeNull()
  })
  it('finds review entries a rule now fits, and counts uses', () => {
    const list = [tx('SOBEYS #1', null, { status: 'review' }), tx('SOBEYS #2', 'groc'), tx('Walmart', null, { status: 'review' })]
    expect(reviewFits({ pattern: 'sobeys', category_id: 'groc' }, list)).toHaveLength(1)
    expect(ruleUses([{ pattern: 'sobeys', category_id: 'groc' }], list).get('sobeys')).toBe(2)
    expect(knownMerchants([tx('Sobeys', null), tx('SOBEYS #2', null), tx('Walmart', null)])).toEqual(['Sobeys', 'Walmart'])
  })
})
