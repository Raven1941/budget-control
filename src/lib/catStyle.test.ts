import { describe, expect, it } from 'vitest'
import { catStyle, autoStyle } from './catStyle'
import { picUrl, PIC_GROUPS } from './catPics'

describe('catStyle', () => {
  it('uses the automatic picture from the English name', () => {
    expect(catStyle({ name_en: 'Groceries' })).toMatchObject({ icon: '🛒' })
  })
  it('gives Housing and Household different icons', () => {
    expect(autoStyle('Housing').icon).toBe('🏠')
    expect(autoStyle('Household').icon).toBe('🛋️')
  })
  it('gives every default category its own icon', () => {
    const names = ['Housing', 'Utilities', 'Phone and internet', 'Groceries', 'Transport and fuel', 'Kids and school', 'Health and pharmacy',
      'Eating out', 'Household', 'Clothing', 'Entertainment', 'Insurance', 'Gifts', 'Other', 'Salary', 'Other income', 'Interest and fees']
    const icons = names.map((n) => autoStyle(n).icon)
    expect(new Set(icons).size).toBe(names.length)
    expect(icons.filter((i) => !picUrl(i))).toEqual([])
  })
  it('prefers the chosen emoji and colour', () => {
    expect(catStyle({ name_en: 'Groceries', icon: '🎣', color: '#123456' })).toEqual({ icon: '🎣', color: '#123456' })
  })
  it('falls back per field when only one is chosen', () => {
    expect(catStyle({ name_en: 'Fishing', color: '#111111' })).toEqual({ icon: '📦', color: '#111111' })
  })
  it('handles a missing category', () => {
    expect(catStyle(null).icon).toBe('🔁')
    expect(catStyle(undefined).icon).toBe('📌')
  })
})

describe('category pictures', () => {
  it('has a picture for everything in the picker, each listed once', () => {
    const all = PIC_GROUPS.flatMap((g) => g.items)
    expect(all.filter((e) => !picUrl(e))).toEqual([])
    expect(new Set(all).size).toBe(all.length)
  })
  it('has a picture for every emoji the old picker offered, so saved categories turn into pictures', () => {
    const old = '🏠 💡 🛒 ⛽ 🚗 🚌 🎒 💊 🦷 🍽️ ☕ 🍕 🛋️ 🔧 🧹 👕 👟 💇 🎬 🎮 📺 📱 💻 🎵 📚 ✈️ 🏖️ 🏨 🎁 🎄 🐶 🐱 🐾 👶 🧸 ⚽ 🏒 🏋️ 🚬 🍺 🍷 💼 💰 💵 🏦 📉 🛡️ 🧾 ⚡ 💧 🔥 🌿 ⚓ 🛠️ ❤️ ⭐ 📦'.split(' ')
    expect(old.filter((e) => !picUrl(e))).toEqual([])
  })
  it('has pictures for a transfer and for no category', () => {
    expect(picUrl(catStyle(null).icon)).toBeTruthy()
    expect(picUrl(catStyle(undefined).icon)).toBeTruthy()
  })
  it('keeps an emoji without a picture as text', () => expect(picUrl('🦄')).toBeNull())
  it('finds the picture with or without the variation selector', () => expect(picUrl('🛡')).toBe(picUrl('🛡️')))
  it('picks from Russian names and does not match inside other words', () => {
    expect(autoStyle('Алкоголь').icon).toBe('🍷')
    expect(autoStyle('Маникюр').icon).toBe('💅')
    expect(autoStyle('Healthcare').icon).toBe('💊')
    expect(autoStyle('Carpet').icon).toBe('📦')
  })
})
