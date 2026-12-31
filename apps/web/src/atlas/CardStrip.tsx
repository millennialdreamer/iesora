import { useEffect, useRef, type ReactNode } from 'react'
import type { Property } from '@iesora/shared'

/** Phone view: swipe between homes and the map follows; tapping a price brings its card here. */
export function CardStrip({
  homes,
  current,
  select,
  render,
}: {
  homes: Property[]
  current: string
  select: (id: string) => void
  render: (p: Property) => ReactNode
}) {
  const track = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(undefined)
  const at = homes.findIndex((p) => p.id === current)
  useEffect(() => {
    const el = track.current
    if (!el || !el.clientWidth || at < 0) return
    if (Math.round(el.scrollLeft / el.clientWidth) !== at)
      el.scrollTo?.({ left: at * el.clientWidth, behavior: 'instant' })
  }, [at])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <div
      className="at-strip"
      ref={track}
      onScroll={(e) => {
        // Photo galleries scroll inside the cards. Only the strip itself changes the selection.
        if (e.target !== e.currentTarget) return
        const el = e.currentTarget
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => {
          const p = homes[Math.round(el.scrollLeft / (el.clientWidth || 1))]
          if (p && p.id !== current) select(p.id)
        }, 130)
      }}
    >
      {homes.map((p, i) => (
        <div className="at-strip-item" key={p.id} aria-hidden={i !== at}>
          {Math.abs(i - at) < 3 && render(p)}
        </div>
      ))}
    </div>
  )
}
