import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { pick } from '@iesora/shared'
import { saveDevice, useDeviceStore } from './device'
import { useShell } from './state'

/** Follows the system until the visitor picks a side. */
export function useDark() {
  const { theme } = useDeviceStore()
  const [system, set] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!q?.addEventListener) return
    const update = () => set(q.matches)
    q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  return theme ? theme === 'dark' : system
}
export function useTheme() {
  const dark = useDark()
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
}
export function ThemeButton() {
  const dark = useDark()
  const { lang } = useShell()
  const l = pick(lang)
  const text = dark
    ? l('切换到日间', 'ライトモードにする', 'Light mode')
    : l('切换到夜间', 'ダークモードにする', 'Dark mode')
  return (
    <button
      type="button"
      className="at-theme"
      title={text}
      aria-label={text}
      onClick={() => saveDevice({ theme: dark ? 'light' : 'dark' })}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
