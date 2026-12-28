import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyTheme } from './lib/theme'
import { installViewportGuard } from './lib/viewportGuard'
import { watchForUpdates } from './lib/appUpdate'

applyTheme()
// Invite links look like  https://…/#/join?code=ABCD1234 : keep the code until the person has signed in.
const join = /[?&]code=([A-Za-z0-9]{4,16})/.exec(location.hash)
if (location.hash.startsWith('#/join') && join) { localStorage.setItem('joinCode', join[1].toUpperCase()); history.replaceState(null, '', location.pathname + '#/') }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())

installViewportGuard()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

// Keep the app on the phone so it opens with no internet (see pwa/sw-template.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(watchForUpdates).catch(() => {}) })
}
