import { useSyncExternalStore } from 'react'
import { deviceStore } from '@iesora/shared'
export type { HideReason, SavedSearch, Note, Device } from '@iesora/shared'

const key = 'iesora.device.v1'
const store = deviceStore({
  get: () => localStorage.getItem(key),
  set: (text) => localStorage.setItem(key, text),
})
export const readDevice = store.read
export const saveDevice = store.save
export const markSeen = store.markSeen
const subscribe = (f: () => void) => {
  const off = store.subscribe(f)
  window.addEventListener('storage', f)
  return () => {
    off()
    window.removeEventListener('storage', f)
  }
}
export const useDeviceStore = () => useSyncExternalStore(subscribe, readDevice)

export function saveRoom(roomKey: string, state: import('@iesora/shared').StudioState) {
  saveDevice((d) => ({ studios: { ...d.studios, [roomKey]: state } }))
  try {
    return (
      JSON.stringify(JSON.parse(localStorage.getItem(key) ?? '{}')?.studios?.[roomKey]) ===
      JSON.stringify(state)
    )
  } catch {
    return false
  }
}
