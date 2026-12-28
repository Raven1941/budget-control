import { useCallback, useEffect, useRef, useState } from 'react'

const WAIT_MS = 5000

/**
 * Delete with Undo: the row hides at once, the real delete runs after 5 seconds unless Undo is tapped.
 * Leaving the page runs any waiting delete straight away, so nothing is left half done.
 */
export function useUndoDelete(commit: (id: string) => Promise<void>) {
  const [pending, setPending] = useState<string | null>(null)
  // waiting for Undo, or being deleted right now: the row stays hidden until the list is loaded again
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const show = useCallback((id: string) => setHidden((s) => { const n = new Set(s); n.delete(id); return n }), [])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingRef = useRef<string | null>(null)
  const commitRef = useRef(commit)
  useEffect(() => { commitRef.current = commit }, [commit])

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const id = pendingRef.current
    pendingRef.current = null
    setPending(null)
    if (id) void commitRef.current(id).finally(() => show(id))
  }, [show])

  const remove = useCallback((id: string) => {
    if (pendingRef.current) flush()
    pendingRef.current = id
    setPending(id)
    setHidden((s) => new Set(s).add(id))
    timer.current = setTimeout(flush, WAIT_MS)
  }, [flush])

  const undo = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (pendingRef.current) show(pendingRef.current)
    pendingRef.current = null
    setPending(null)
  }, [show])

  useEffect(() => {
    // closing or leaving the app also finishes the delete
    const away = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', away)
    return () => { document.removeEventListener('visibilitychange', away); flush() }
  }, [flush])
  return { pending, hidden, remove, undo }
}
