import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { deviceStore } from '@iesora/shared'

const key = 'iesora.device.v1'
const file = () => new File(Paths.document, key + '.json')
// Reading a file on every render would be slow, so the text is kept in memory after the first read.
let kept: string | null | undefined
const store = deviceStore(
  Platform.OS === 'web'
    ? { get: () => localStorage.getItem(key), set: (text) => localStorage.setItem(key, text) }
    : {
        get: () => (kept === undefined ? (kept = file().exists ? file().textSync() : null) : kept),
        set: (text) => {
          const f = file()
          if (!f.exists) f.create()
          f.write(text)
          kept = text
        },
      },
)
export const readDevice = store.read
export const saveDevice = store.save
export const markSeen = store.markSeen
export const useDevice = () => useSyncExternalStore(store.subscribe, store.read, store.read)
export const hideHome = (id: string) => saveDevice((d) => ({ hidden: { ...d.hidden, [id]: 'other' } }))
export const unhideHome = (id: string) =>
  saveDevice((d) => {
    const next = { ...d.hidden }
    delete next[id]
    return { hidden: next }
  })

export function saveRoom(roomKey: string, state: import('@iesora/shared').StudioState) {
  saveDevice((d) => ({ studios: { ...d.studios, [roomKey]: state } }))
  try {
    const text = Platform.OS === 'web' ? localStorage.getItem(key) : file().textSync()
    return JSON.stringify(JSON.parse(text ?? '{}')?.studios?.[roomKey]) === JSON.stringify(state)
  } catch {
    return false
  }
}
