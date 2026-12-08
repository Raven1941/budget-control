export type Theme = 'auto' | 'light' | 'dark'

export function getTheme(): Theme {
  return (localStorage.getItem('theme') as Theme) || 'auto'
}

export function applyTheme(t: Theme = getTheme()) {
  const root = document.documentElement
  if (t === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', t)
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A0E13' : '#F2F4F7')
}

export function setTheme(t: Theme) {
  localStorage.setItem('theme', t)
  applyTheme(t)
}
