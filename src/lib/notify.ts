import { DEFAULT_PREFS, type NotifyPrefs } from './alerts'

/*
 * Phone notifications on this device.
 *  - Settings and the list of alerts already shown are kept on this phone (localStorage).
 *  - "Local" notifications: shown by the app itself when it opens and finds a new alert.
 *  - "Push": the phone is registered on the server (Supabase), which sends alerts while the app is closed.
 *    When push is on, the app does not also show local ones, so nothing comes twice.
 */

const PREFS = 'notify-prefs-v1'
const SEEN = 'notify-seen-v1'
const PUSH = 'notify-push-v1'

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } as T : d } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full */ } }

export const loadPrefs = (): NotifyPrefs => read(PREFS, DEFAULT_PREFS)
export const savePrefs = (p: NotifyPrefs) => write(PREFS, p)
export const loadSeen = (): Record<string, string> => read(SEEN, {} as Record<string, string>)
export const saveSeen = (s: Record<string, string>) => write(SEEN, s)
/** true when this phone is registered for push on the server. */
export const pushOn = (): boolean => read(PUSH, { on: false }).on
export const setPushOn = (on: boolean) => write(PUSH, { on })

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported'
export function permission(): Permission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}
export const isIOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)
export const isStandalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)

export async function askPermission(): Promise<Permission> {
  if (permission() === 'unsupported') return 'unsupported'
  try { return await Notification.requestPermission() } catch { return permission() }
}

/** Show one notification (through the service worker when there is one, so a tap opens the app). */
export async function showLocal(title: string, body: string, tag: string, url: string): Promise<void> {
  if (permission() !== 'granted') return
  const opts = { body, tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url } }
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) { await reg.showNotification(title, opts); return }
  } catch { /* fall back below */ }
  try { new Notification(title, opts) } catch { /* Android Chrome needs the service worker */ }
}

/** The browser's push key format. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Register this phone for push with the server key. Returns the subscription to save on the server. */
export async function subscribePush(publicKey: string): Promise<PushSubscriptionJSON | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  return sub.toJSON()
}
export async function unsubscribePush(): Promise<string | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager?.getSubscription()
  if (!sub) return null
  const endpoint = sub.endpoint
  await sub.unsubscribe().catch(() => {})
  return endpoint
}
