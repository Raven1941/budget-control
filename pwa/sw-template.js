/* Family Budget service worker: keeps the app itself on the phone so it opens with no internet.
   Data (transactions etc.) is kept by the app in IndexedDB, not here. Built by vite.config.ts. */
const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const PICTURES = __PICTURES__
const APP = 'app-' + VERSION
const IMAGES = 'images-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

/** Saves the category pictures for offline use. They stay between versions (the file name has a hash), and one that
    fails to load is simply fetched when it is first shown. */
async function savePictures() {
  const c = await caches.open(IMAGES)
  const saved = new Set((await c.keys()).map((r) => new URL(r.url).pathname))
  await Promise.allSettled(PICTURES.filter((p) => !saved.has(p)).map((p) => c.add(p)))
}

self.addEventListener('activate', (e) => {
  savePictures().catch(() => {})
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== APP && k !== IMAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Category pictures from Supabase Storage: keep a copy so they show offline.
  if (url.origin !== self.location.origin) {
    // Also the Inter font from Google Fonts, so the app looks the same offline.
    if (url.pathname.includes('/storage/v1/object/public/') || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      e.respondWith(caches.open(IMAGES).then(async (c) => {
        const hit = await c.match(req)
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok || res.type === 'opaque') c.put(req, res.clone())
        return res
      }))
    }
    return // Supabase API calls go straight to the network; the app handles offline itself.
  }

  // Opening the app: fresh page when online (so updates arrive), saved page when offline or very slow.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await Promise.race([fetch(req), timeout(4000)])
        if (res.ok) { const c = await caches.open(APP); c.put('/', res.clone()) }
        return res
      } catch {
        return (await caches.match('/', { ignoreSearch: true, ignoreVary: true })) || (await caches.match('/index.html')) || Response.error()
      }
    })())
    return
  }

  // Built files have a hash in the name and never change: cache first.
  e.respondWith(caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && url.pathname !== '/sw.js') caches.open(APP).then((c) => c.put(req, res.clone()))
    return res
  })))
})

// ---- Notifications ----
// Push from the server (send-alerts): { title, body, url, tag }
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { title: 'Family Budget', body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || 'Family Budget', {
    body: d.body || '', tag: d.tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' },
  }))
})

// Tap on a notification: open the app on the right screen (or bring the open app to the front).
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const path = (e.notification.data && e.notification.data.url) || '/'
  const target = self.location.origin + '/#' + path
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.startsWith(self.location.origin)) { c.navigate(target).catch(() => {}); return c.focus() }
    }
    return self.clients.openWindow(target)
  }))
})
