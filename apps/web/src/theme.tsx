import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { pick } from '@iesora/shared'
import { saveDevice, useDeviceStore } from './device'
import { usePath, useShell } from './state'
import { LookButton, useLook } from './looks/look'

/** Follows the system until the visitor picks a side. The map and its homes open in daylight. */
export function useDark() {
  const { theme } = useDeviceStore(),
    map = /^\/(?:unit|city)\/?(\?|$)/.test(usePath())
  const [system, set] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!q?.addEventListener) return
    const update = () => set(q.matches)
    q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  return theme ? theme === 'dark' : !map && system
}
export function useTheme() {
  const dark = useDark(),
    look = useLook()
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = dark ? 'dark' : 'light'
    root.dataset.look = look
    const bar = getComputedStyle(root).getPropertyValue('--bar').trim()
    if (bar) document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar)
  }, [dark, look])
}
export function ThemeButton() {
  const dark = useDark()
  const { lang } = useShell()
  const l = pick(lang)
  const text = dark
    ? l('切换到日间', 'ライトモードにする', 'Light mode')
    : l('切换到夜间', 'ダークモードにする', 'Dark mode')
  return (
    <>
      <LookButton />
      <button
        type="button"
        className="at-theme"
        title={text}
        aria-label={text}
        onClick={() => saveDevice({ theme: dark ? 'light' : 'dark' })}
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </>
  )
}
