import { useRef, useState, type ReactNode } from 'react'

const OPEN = 88 // px the row slides left to show Delete

/**
 * A list row that opens on tap and slides left (finger swipe) to show a Delete button.
 * Delete itself is undoable by the caller, so one swipe never loses data.
 */
export function SwipeRow({ children, onOpen, onDelete, deleteLabel, disabled, className = '' }: {
  children: ReactNode; onOpen: () => void; onDelete: () => void; deleteLabel: string; disabled?: boolean; className?: string
}) {
  const [dx, setDx] = useState(0)
  const [open, setOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null)
  const moved = useRef(false)

  const down = (e: React.PointerEvent) => {
    if (disabled || e.pointerType === 'mouse') return
    start.current = { x: e.clientX, y: e.clientY, base: open ? -OPEN : 0, horizontal: null }
    moved.current = false
  }
  const move = (e: React.PointerEvent) => {
    const s = start.current
    if (!s) return
    const ddx = e.clientX - s.x, ddy = e.clientY - s.y
    if (s.horizontal == null && Math.abs(ddx) + Math.abs(ddy) > 8) s.horizontal = Math.abs(ddx) > Math.abs(ddy)
    if (!s.horizontal) return
    moved.current = true
    setDragging(true)
    setDx(Math.max(-OPEN - 24, Math.min(0, s.base + ddx)))
  }
  const up = () => {
    const s = start.current
    start.current = null
    setDragging(false)
    if (!s || !s.horizontal) return
    const isOpen = dx < -OPEN / 2
    setOpen(isOpen); setDx(isOpen ? -OPEN : 0)
  }
  const click = () => {
    if (moved.current) { moved.current = false; return }
    if (open) { setOpen(false); setDx(0); return }
    onOpen()
  }

  return (
    <div className={`swipe ${className}`}>
      {!disabled && (
        <button type="button" className="swipe-del" style={{ visibility: dx < 0 || dragging ? 'visible' : 'hidden' }} tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={() => { setOpen(false); setDx(0); onDelete() }}>
          {deleteLabel}
        </button>
      )}
      <div className="swipe-body" style={{ transform: `translateX(${dx}px)`, transition: dragging ? 'none' : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div role="button" tabIndex={0} className="tx-row tap" onClick={click} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}>
          {children}
        </div>
      </div>
    </div>
  )
}
