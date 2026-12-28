/** Pages with a form in progress: never reload these. */
const BUSY = /^#\/(?:add|scan|import)/

/**
 * On a phone the app stays open in the background for days, so it would keep running an old version.
 * Each time it comes back to the screen, look for a new version; once one is installed, load it the next time
 * the app is opened, and never while a form is being filled in.
 */
export function watchForUpdates(reg: ServiceWorkerRegistration) {
  let ready = false
  const had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) ready = true })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (ready && !BUSY.test(location.hash) && !document.querySelector('form.card, .card form')) location.reload()
    else reg.update().catch(() => {})
  })
}
