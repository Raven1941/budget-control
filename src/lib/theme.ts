export type Theme = 'auto' | 'light' | 'dark'
/** Visual style. 'glass' (Ocean Glass) is the default; 'classic' is the original teal look. */
export type Look = 'glass' | 'classic'

function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, v: string) {
  try { localStorage.setItem(key, v) } catch { /* private mode: keep for this visit only */ }
}

export function getTheme(): Theme {
  return (read('theme') as Theme) || 'auto'
}

export function getLook(): Look {
  return read('look') === 'classic' ? 'classic' : 'glass'
}

export function isDark(t: Theme = getTheme()): boolean {
  return t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
}

/** Phone status bar colour for each look and mode. */
export function barColor(look: Look, dark: boolean): string {
  if (look === 'glass') return dark ? '#060A10' : '#EAF1F3'
  return dark ? '#0A0E13' : '#F2F4F7'
}

export function applyTheme(t: Theme = getTheme(), look: Look = getLook()) {
  const root = document.documentElement
  if (t === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', t)
  root.setAttribute('data-look', look)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColor(look, isDark(t)))
}

export function setTheme(t: Theme) {
  write('theme', t)
  applyTheme(t)
}

export function setLook(l: Look) {
  write('look', l)
  applyTheme(getTheme(), l)
}
