import type { TKey } from './i18n'

/** Turn a request_join database error into a message key. */
export function joinErrorKey(message: string): TKey | null {
  const m = message.toLowerCase()
  if (m.includes('not valid or expired')) return 'errCodeInvalid'
  if (m.includes('another email')) return 'errCodeEmail'
  if (m.includes('name required')) return 'errNameNeeded'
  return null
}
