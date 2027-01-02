import { spotlightSchema } from './spotlight.js'
import { emptyProfile } from './finderText.js'
import { finderPreferences, pinSchema, type Preferences, type DestinationPin } from './preferences.js'
import type { Profile } from './find.js'
import type { Placed } from './floor.js'

/** Choices that belong to this device. They work before login and never leave the device. */
export type HideReason = 'price' | 'far' | 'old' | 'small' | 'other'
export type SavedSearch = {
  id: string
  name: string
  query: string
  at: string
  ids: string[]
  prices: Record<string, number>
}
export type Note = { text: string; stars: number; marks: Record<string, boolean>; at: string }
/** Four complete appearances of the same site. */
export const looks = ['a', 'b', 'c', 'd'] as const
export type Look = (typeof looks)[number]
export type Device = {
  hidden: Record<string, HideReason>
  seen: string[]
  language?: 'zh' | 'ja' | 'en'
  discovery?: Preferences
  spotlight?: Preferences
  pins?: DestinationPin[]
  compare?: string[]
  profile?: Profile
  searches: SavedSearch[]
  notes: Record<string, Note>
  theme?: 'light' | 'dark'
  look?: Look
  moveIn?: string
  recent: string[]
  visit?: { at: string; ids: string[]; prices: Record<string, number> }
  papers: Record<string, boolean>
  steps: Record<string, boolean>
  /** Furniture tried out on each home's floor plan. */
  rooms: Record<string, Placed[]>
  studios?: Record<string, import('./studio/project.js').StudioState>
}
const blank: Device = {
  hidden: {},
  seen: [],
  searches: [],
  notes: {},
  recent: [],
  papers: {},
  steps: {},
  rooms: {},
}
const isRecord = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x)
function parse(text: string | null): Device {
  if (!text) return blank
  try {
    const v: unknown = JSON.parse(text)
    if (!isRecord(v)) return blank
    const list = (x: unknown) =>
      Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []
    const p = v.profile
    return {
      ...blank,
      ...(v as Partial<Device>),
      hidden: isRecord(v.hidden) ? (v.hidden as Device['hidden']) : {},
      notes: isRecord(v.notes) ? (v.notes as Device['notes']) : {},
      papers: isRecord(v.papers) ? (v.papers as Device['papers']) : {},
      studios: isRecord(v.studios) ? (v.studios as Device['studios']) : {},
      rooms: isRecord(v.rooms) ? (v.rooms as Device['rooms']) : {},
      steps: isRecord(v.steps) ? (v.steps as Device['steps']) : {},
      seen: list(v.seen),
      language: v.language === 'ja' || v.language === 'en' || v.language === 'zh' ? v.language : undefined,
      discovery: finderPreferences.safeParse(v.discovery).data,
      spotlight: spotlightSchema.safeParse(v.spotlight).data,
      pins: pinSchema.array().max(20).safeParse(v.pins).data,
      compare: list(v.compare).slice(0, 3),
      recent: list(v.recent),
      searches: Array.isArray(v.searches)
        ? (v.searches as SavedSearch[]).filter((s) => isRecord(s) && Array.isArray(s.ids))
        : [],
      profile: isRecord(p) ? { ...emptyProfile, ...(p as Partial<Profile>) } : undefined,
    }
  } catch {
    return blank
  }
}
/** The same memory on every platform; only where the text is kept differs. */
export function deviceStore(storage: { get: () => string | null; set: (text: string) => void }) {
  const listeners = new Set<() => void>()
  let cached: Device | undefined, raw: string | null | undefined
  function read(): Device {
    if (cached && raw === undefined) return cached
    try {
      const text = storage.get()
      if (cached && text === raw) return cached
      raw = text
      return (cached = parse(text))
    } catch {
      // Storage is blocked: keep the choices for this page only.
      raw = undefined
      return (cached ??= blank)
    }
  }
  function save(change: Partial<Device> | ((d: Device) => Partial<Device>)) {
    const now = read()
    const next = { ...now, ...(typeof change === 'function' ? change(now) : change) }
    cached = next
    try {
      const text = JSON.stringify(next)
      storage.set(text)
      raw = text
    } catch {
      raw = undefined
    }
    for (const f of listeners) f()
  }

  return {
    read,
    save,
    subscribe(f: () => void) {
      listeners.add(f)
      return () => {
        listeners.delete(f)
      }
    },
    markSeen(id: string) {
      if (!read().seen.includes(id)) save((d) => ({ seen: [id, ...d.seen].slice(0, 300) }))
    },
  }
}
