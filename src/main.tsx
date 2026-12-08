import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { applyTheme } from './lib/theme'

applyTheme()
// Invite links look like  https://…/#/join?code=ABCD1234 : keep the code until the person has signed in.
const join = /[?&]code=([A-Za-z0-9]{4,16})/.exec(location.hash)
if (location.hash.startsWith('#/join') && join) { localStorage.setItem('joinCode', join[1].toUpperCase()); history.replaceState(null, '', location.pathname + '#/') }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
