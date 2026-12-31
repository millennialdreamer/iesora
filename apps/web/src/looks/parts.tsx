import { useEffect, useRef, useState, type ReactNode } from 'react'
import { pick } from '@iesora/shared'
import { useShell } from '../state'

/** A word in a sentence that opens the device's own list. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  set,
}: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  set: (v: T) => void
}) {
  return (
    <label className="lk-pick">
      <span aria-hidden="true">{options.find(([v]) => v === value)?.[1]}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(options.find(([v]) => String(v) === e.target.value)![0])}
      >
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
/** A number that rolls to its next value. */
export function Roll({ n }: { n: number }) {
  const [shown, show] = useState(n)
  const from = useRef(n)
  useEffect(() => {
    const start = from.current
    from.current = n
    if (start === n || matchMedia?.('(prefers-reduced-motion: reduce)').matches) return show(n)
    let frame = 0
    const begun = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, (t - begun) / 280)
      show(Math.round(start + (n - start) * (1 - (1 - k) ** 3)))
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // A hidden page gets no frames, so the final value must not depend on them.
    const end = window.setTimeout(() => show(n), 400)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(end)
      show(n)
    }
  }, [n])
  return <span className="lk-roll">{shown}</span>
}
export function Calendar({
  value,
  min,
  max,
  set,
}: {
  value: string
  min: string
  max?: string
  set: (v: string) => void
}) {
  const { lang } = useShell()
  const l = pick(lang)
  const [month, turn] = useState(value.slice(0, 7))
  const [y, m] = month.split('-').map(Number) as [number, number]
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const step = (d: number) => turn(new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7))
  const names = l('一二三四五六日', '月火水木金土日', 'MTWTFSS')
  const title = l(
    y + ' 年 ' + m + ' 月',
    y + '年' + m + '月',
    new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  )
  return (
    <div className="lk-cal" role="group" aria-label={title}>
      <header>
        <b>{title}</b>
        <button
          type="button"
          disabled={month <= min.slice(0, 7)}
          aria-label={l('上个月', '前の月', 'Previous month')}
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          disabled={!!max && month >= max.slice(0, 7)}
          aria-label={l('下个月', '次の月', 'Next month')}
          onClick={() => step(1)}
        >
          ›
        </button>
      </header>
      <div>
        {[...names].map((n, i) => (
          <small key={i}>{n}</small>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = month + '-' + String(i + 1).padStart(2, '0')
          return (
            <button
              type="button"
              key={day}
              aria-label={day}
              aria-pressed={day === value}
              disabled={day < min || (!!max && day > max)}
              onClick={() => set(day)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}
/** An empty page still has a window in it. */
export function EmptyArt({ children }: { children?: ReactNode }) {
  return (
    <>
      <svg className="lk-window" viewBox="0 0 120 120" aria-hidden="true">
        <path className="sky" d="M26 104V50a34 36 0 0 1 68 0v54Z" />
        <circle className="ball" cx="74" cy="48" r="11" />
        <path className="frame" d="M26 104V50a34 36 0 0 1 68 0v54ZM60 14v90M26 62h68M16 105h88" />
      </svg>
      {children}
    </>
  )
}
