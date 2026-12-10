import { useData } from '../lib/data'
import { useI18n } from '../lib/i18n'

/** Small strip on top of every screen: offline, changes waiting to sync, or a change the server refused. */
export function SyncBanner() {
  const { sync, store } = useData()
  const { t, lang } = useI18n()
  if (!sync) return null
  const when = sync.lastSync ? new Date(sync.lastSync).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-CA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null
  return (
    <>
      {(!sync.online || sync.pending > 0) && (
        <div className={`sync-banner ${sync.online ? 'pending' : 'off'}`} role="status" aria-live="polite">
          <span className="sync-dot" aria-hidden />
          <span className="sync-text">
            {!sync.online && <b>{t('offlineNow')}</b>}
            {sync.pending > 0 && <span>{sync.syncing ? t('syncingNow', { n: sync.pending }) : t('pendingSync', { n: sync.pending })}</span>}
            {!sync.online && when && <span className="muted">{t('lastSynced', { x: when })}</span>}
          </span>
          {sync.pending > 0 && sync.online && !sync.syncing && <button type="button" className="link small" onClick={() => void store.sync?.syncNow()}>{t('syncNow')}</button>}
        </div>
      )}
      {sync.failed.map((f, i) => (
        <p key={i} className="error" role="alert">
          {t('syncFailed', { e: f.message })} <button type="button" className="link small" onClick={() => store.sync?.clearFailed()}>{t('dismiss')}</button>
        </p>
      ))}
    </>
  )
}
