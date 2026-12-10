/* Family Budget service worker: keeps the app itself on the phone so it opens with no internet.
   Data (transactions etc.) is kept by the app in IndexedDB, not here. Built by vite.config.ts. */
const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const APP = 'app-' + VERSION
const IMAGES = 'images-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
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
