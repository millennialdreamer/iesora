import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Palette } from 'lucide-react'
import { lookName, looks, pick, type Look } from '@iesora/shared'
import { readDevice, saveDevice, useDeviceStore } from '../device'
import { appPath } from '../sitePaths'
import { useShell } from '../state'

const isLook = (x: unknown): x is Look => looks.includes(x as Look)
// A link such as /?look=c opens the site in that appearance and keeps it.
if (typeof location !== 'undefined') {
  const url = new URL(location.href),
    asked = url.searchParams.get('look')
  if (isLook(asked)) {
    saveDevice({ look: asked })
    url.searchParams.delete('look')
    history.replaceState(history.state, '', url)
  }
}
// Set before the first paint, so a page never starts in another appearance.
if (typeof document !== 'undefined') {
  const { look, theme } = readDevice()
  document.documentElement.dataset.look = isLook(look) ? look : 'b'
  document.documentElement.dataset.theme =
    theme ??
    (!/^\/(unit\/?)?$/.test(appPath(location.pathname)) &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light')
}
/** Inside the app, the map takes the app's appearance without touching the one saved for the website. */
export const LentLook = createContext<Look | undefined>(undefined)
export const useLook = (): Look => {
  const lent = useContext(LentLook)
  const { look } = useDeviceStore()
  if (lent) return lent
  return isLook(look) ? look : 'b'
}
/** Colours for the map picture. It is stored as masks: red is water, green is parks, blue is roads and names. */
export type MapInk = { land: string; water: string; park: string; ink: string; rail: number; mono?: string }
export const mapInk: Record<Look, [day: MapInk, night: MapInk]> = {
  a: [
    { land: '#e6e9e3', water: '#cbd2cf', park: '#dce1d8', ink: '#7b827d', rail: 1.2, mono: '#a3a9a4' },
    { land: '#1b1e1d', water: '#2c3331', park: '#212624', ink: '#8c948e', rail: 1.2, mono: '#565e59' },
  ],
  b: [
    { land: '#f6f2e6', water: '#a6d2f5', park: '#cde6b4', ink: '#7a7566', rail: 2 },
    { land: '#16213a', water: '#1d3c68', park: '#1b3038', ink: '#8a9bbd', rail: 2 },
  ],
  c: [
    { land: '#ffe7a6', water: '#2f6bff', park: '#7fd19a', ink: '#8a6a2a', rail: 4, mono: '#ffffff' },
    { land: '#23235a', water: '#3347c9', park: '#24504f', ink: '#a6a4dd', rail: 4, mono: '#5b5bb0' },
  ],
  d: [
    { land: '#1e2531', water: '#2a3b57', park: '#22322f', ink: '#8f99a8', rail: 3.4 },
    { land: '#12161e', water: '#23395c', park: '#172320', ink: '#77818f', rail: 3.4 },
  ],
}
export function LookButton() {
  const look = useLook(),
    { lang } = useShell()
  const [open, set] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const title = pick(lang)('换外观', '見た目を変える', 'Change the look')
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node))
        set(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', away)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', away)
    }
  }, [open])
  return (
    <div className="lk-switch" ref={box}>
      <button
        type="button"
        className="at-theme"
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <Palette size={18} />
      </button>
      {open && (
        <div className="lk-menu" role="group" aria-label={title}>
          {looks.map((x) => (
            <button
              type="button"
              key={x}
              data-sample={x}
              aria-pressed={x === look}
              onClick={() => {
                saveDevice({ look: x })
                set(false)
              }}
            >
              <span className="lk-swatch">
                <b>{pick(lang)('晴', '晴', 'Aa')}</b>
              </span>
              {lookName(x, lang)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
