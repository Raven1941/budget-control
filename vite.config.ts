import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/** Writes dist/sw.js with the list of built files, so the whole app is stored on the phone and opens offline. */
function serviceWorker(): Plugin {
  return {
    name: 'family-budget-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const pub = readdirSync(new URL('./public', import.meta.url)).filter((f) => !f.startsWith('.'))
      const files = ['/', ...[...built, ...pub].filter((f) => f !== 'index.html' && f !== 'sw.js').map((f) => '/' + f)]
      const version = createHash('sha256').update(built.sort().join('|')).digest('hex').slice(0, 12)
      const source = readFileSync(new URL('./pwa/sw-template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), serviceWorker()],
})
