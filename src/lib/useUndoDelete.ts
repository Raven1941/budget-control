import { useCallback, useEffect, useRef, useState } from 'react'

const WAIT_MS = 5000

/**
 * Delete with Undo: the row hides at once, the real delete runs after 5 seconds unless Undo is tapped.
 * Leaving the page runs any waiting delete straight away, so nothing is left half done.
 */
export function useUndoDelete(commit: (id: string) => Promise<void>) {
  const [pending, setPending] = useState<string | null>(null)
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
    if (id) void commitRef.current(id)
  }, [])

  const remove = useCallback((id: string) => {
    if (pendingRef.current) flush()
    pendingRef.current = id
    setPending(id)
    timer.current = setTimeout(flush, WAIT_MS)
  }, [flush])

  const undo = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    pendingRef.current = null
    setPending(null)
  }, [])

  useEffect(() => () => flush(), [flush])
  return { pending, remove, undo }
}
