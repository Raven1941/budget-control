/**
 * 3D category pictures (src/assets/cat, see LICENSE.txt there). A picture is named by its emoji, and the emoji is what
 * the database keeps in categories.icon. So emoji chosen before this set existed turn into pictures by themselves, and
 * an emoji without a picture is still shown as plain text.
 */
const FILES = import.meta.glob<string>('../assets/cat/*.webp', { eager: true, query: '?url&no-inline', import: 'default' })

/** '🛡️' -> '1f6e1': hex code points without the variation selector. */
const picName = (emoji: string) => [...emoji].map((ch) => ch.codePointAt(0)!.toString(16)).filter((cp) => cp !== 'fe0f').join('-')

/** Picture URL for an emoji, or null when the set has none. */
export const picUrl = (emoji: string): string | null => FILES[`../assets/cat/${picName(emoji)}.webp`] ?? null

/** Pictures offered in the category editor, by theme. `key` is the i18n key of the theme name. */
export const PIC_GROUPS = [
  { key: 'pg_home', items: '🏠 🏡 🏢 🔑 🛋️ 🛏️ 🛁 🚿 🚪 🪴 🧹 🧺 🧽 🧼 🧻 🔧 🔨 🛠️ 🪛 🖼️ 🕯️ 🪑'.split(' ') },
  { key: 'pg_bills', items: '💡 ⚡ 💧 🔥 🌡️ ♻️ 🗑️ 📱 ☎️ 🛜 📡 💻 📺 🧾 📄 🛡️ ☂️ ⚖️'.split(' ') },
  { key: 'pg_food', items: '🛒 🛍️ 🍎 🥦 🥕 🍞 🥛 🧀 🥩 🐟 🥚 🍽️ 🍔 🍕 🍣 🍜 🌮 🥗 🥪 🍱 🥡 ☕ 🧋 🥤 🍰 🎂 🍩 🍦 🍫 🍺 🍷 🍸 🥂'.split(' ') },
  { key: 'pg_transport', items: '🚗 🚙 🛻 🚕 🚌 🚇 🚆 ⛽ 🔋 🅿️ 🛞 🚲 🛴 🏍️ ⛴️ 🚢 ⛵ ⚓ ✈️ 🧳 🏖️ 🏝️ 🏨 🏕️ 🗺️ 🌍 🎫'.split(' ') },
  { key: 'pg_family', items: '👶 🍼 🧸 🎒 🏫 🎓 ✏️ 📚 🎨 🪁 👨‍👩‍👧 💍 ❤️ 💐 🐱 🐈 🐶 🐕 🐾 🐰 🐹 🐦 🐠 🦴'.split(' ') },
  { key: 'pg_health', items: '💊 🩺 🏥 🦷 👓 🩹 💉 🧘 💅 💄 💇 💇‍♀️ 💈 ✂️ 🧴 🪞 🪒 🌸 👕 👖 👗 👟 👠 🧥 🧦 🧢 👜 💎 ⌚'.split(' ') },
  { key: 'pg_fun', items: '🎬 🍿 🎮 🎵 🎧 🎸 🎤 🎭 🎟️ 🎲 🎳 ⚽ 🏀 🏒 ⛸️ 🎾 🏊 🏋️ 🎣 ⛷️ 📷 🎁 🎈 🎉 🎄 🎃 🚬'.split(' ') },
  { key: 'pg_money', items: '💼 💰 💵 💸 💳 🪙 🏦 📈 📉 📊 🐷 🧮 🤝 🏆 👷 ⚙️ 🏭 📦 🚚 ✉️ 📌 🔖 🌿 🌻 ⭐ ✨ 🎯 🔁'.split(' ') },
] as const satisfies readonly { key: string; items: string[] }[]
