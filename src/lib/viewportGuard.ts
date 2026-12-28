/*
 * iPhone: keep the bottom menu at the bottom.
 *
 * iOS 26 has a fault: after the on-screen keyboard closes, the page can keep the smaller (or shifted) screen area it
 * had while the keyboard was open. Everything pinned to the bottom of the screen then hangs in the middle,
 * on every page, until the app is restarted. It happens most often when a form closes while its field still has focus
 * (Save on the Add screen). See https://developer.apple.com/forums/thread/800154
 *
 * Three steps, each only when needed:
 *  1. Let go of the field before a form closes, so iOS closes the keyboard the normal way.
 *  2. After the keyboard has closed, make iOS measure the screen again.
 *  3. If it is still wrong, move the pinned parts by the missing distance (--vv-shift in index.css).
 * The menu is also hidden while typing, so it can't ride on top of the keyboard.
 */

const NOT_TEXT = /^(?:button|checkbox|color|date|datetime-local|file|hidden|image|month|radio|range|reset|submit|time|week)$/

/** Does this element open the on-screen keyboard? */
export function opensKeyboard(el: { tagName?: string; type?: string; isContentEditable?: boolean } | null | undefined): boolean {
  if (!el) return false
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return true
  return el.tagName === 'INPUT' && !NOT_TEXT.test(el.type ?? 'text')
}

const MIN_SHIFT = 8

/**
 * How far (px) the pinned parts hang above the real bottom of the screen.
 * @param pinnedBottom where "bottom: 0" ends up now, in page-area coordinates
 * @param offsetTop    how far the visible area is shifted inside the page area
 * @param fullHeight   the height seen before the keyboard opened; null when it can change by itself (Safari's own bars)
 */
export function pinnedShift(m: { pinnedBottom: number; offsetTop: number; fullHeight: number | null; scale: number }): number {
  if (m.scale > 1.01) return 0 // zoomed in with two fingers: the shift is intended
  const seen = m.pinnedBottom - Math.max(0, m.offsetTop)
  const shift = (m.fullHeight ?? m.pinnedBottom) - seen
  return shift > MIN_SHIFT ? Math.round(shift) : 0
}

/** Close the keyboard before the current form or page goes away. */
export function dropKeyboard() {
  const el = document.activeElement as HTMLElement | null
  if (opensKeyboard(el as HTMLInputElement | null)) el!.blur()
}

const SETTLE_MS = 400 // the keyboard's closing animation
let settle: (() => void) | null = null

/** Check the menu position again, e.g. after moving to another page. */
export function settleViewport() { settle?.() }

export function installViewportGuard() {
  if (settle || !matchMedia('(pointer: coarse)').matches) return
  const root = document.documentElement
  const standalone = matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:0;visibility:hidden;pointer-events:none'
  document.body.appendChild(probe)

  const typing = () => opensKeyboard(document.activeElement as HTMLInputElement | null)
  // Full screen height per width (portrait / landscape). Only a height that stayed the same for a moment counts.
  const full = new Map<number, number>()
  let last = 0
  const learn = () => {
    if (typing()) { last = 0; return }
    const h = innerHeight
    if (h === last && h > (full.get(innerWidth) ?? 0)) full.set(innerWidth, h)
    last = h
  }
  const measure = () => pinnedShift({
    pinnedBottom: probe.getBoundingClientRect().bottom, offsetTop: visualViewport?.offsetTop ?? 0,
    scale: visualViewport?.scale ?? 1, fullHeight: standalone ? full.get(innerWidth) ?? null : null,
  })
  const place = () => {
    const v = typing() ? 0 : measure()
    if (v) root.style.setProperty('--vv-shift', `${v}px`); else root.style.removeProperty('--vv-shift')
  }
  /** Ask iOS to measure the screen again. */
  const heal = () => {
    const x = scrollX, y = scrollY
    scrollTo(x, y > 0 ? y - 1 : 1)
    scrollTo(x, y)
    const app = document.getElementById('root')
    if (!app || !measure()) return
    // Hiding and showing the full-height element makes iOS recalculate its height; nothing is painted in between.
    app.style.display = 'none'
    void app.offsetHeight
    app.style.display = ''
    for (const a of app.getAnimations({ subtree: true })) { try { a.finish() } catch { /* endless ones (spinner) */ } }
    scrollTo(x, y)
  }

  let timers: ReturnType<typeof setTimeout>[] = []
  let healed = false
  const check = () => {
    // Android's Back button closes the keyboard but leaves the field focused: show the menu again then
    const h = Math.max(full.get(innerWidth) ?? 0, innerHeight)
    const open = typing() && (visualViewport?.height ?? innerHeight) < h - 100
    root.classList.toggle('typing', open)
    if (typing()) healed = false
    else if (!healed && measure()) { healed = true; heal() }
    learn()
    place()
  }
  settle = () => {
    root.classList.toggle('typing', typing())
    timers.forEach(clearTimeout)
    timers = [setTimeout(check, SETTLE_MS), setTimeout(check, SETTLE_MS * 2.5)]
  }

  document.addEventListener('focusin', settle)
  document.addEventListener('focusout', settle)
  // iOS sends no "focusout" when a focused field is removed from the page, so also check after every tap.
  document.addEventListener('click', settle)
  document.addEventListener('submit', dropKeyboard, true)
  document.addEventListener('visibilitychange', settle)
  visualViewport?.addEventListener('resize', settle)
  visualViewport?.addEventListener('scroll', settle)
  addEventListener('resize', settle)
  settle()
}
