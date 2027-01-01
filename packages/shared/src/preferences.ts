import { z } from 'zod'
import { isCalendarDate, tags } from './domain.js'
import { views, builds, faces, extras } from './cityStock.js'
import { calms, nears } from './cityWords.js'

export const pinSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(80),
  lat: z.number().finite().min(-85).max(85),
  lng: z.number().finite().min(-180).max(180),
})
export type DestinationPin = z.infer<typeof pinSchema>
const limit = (max: number) => z.number().int().positive().max(max).optional()
const name = z.string().trim().min(1).max(100)
const names = z.array(name).max(100).optional()
const changes = z.union([z.literal(0), z.literal(1), z.literal(2)]).optional()
export const tripRule = z.object({ target: pinSchema, commute: limit(360), changes })
export type TripRule = z.infer<typeof tripRule>
export const multiKeys = [
  'areas',
  'lines',
  'stops',
  'layouts',
  'builds',
  'faces',
  'views',
  'near',
  'calm',
  'extras',
  'tags',
] as const
export const numberKeys = ['monthly', 'least', 'initial', 'walk', 'size', 'age', 'floor'] as const
export type MultiKey = (typeof multiKeys)[number]
export type NumberKey = (typeof numberKeys)[number]
export const finderPreferences = z
  .object({
    text: z.string().trim().max(120).optional(),
    target: pinSchema.optional(),
    commute: limit(360),
    changes,
    moreTrips: z.array(tripRule).max(2).optional(),
    monthly: limit(100000000),
    least: limit(100000000),
    initial: limit(1000000000),
    walk: limit(240),
    size: limit(9999),
    floor: limit(200),
    age: limit(200),
    areas: names,
    lines: names,
    stops: names,
    layout: z.string().max(12).optional(), // existing devices
    layouts: names,
    builds: z.array(z.enum(builds)).max(builds.length).optional(),
    faces: z.array(z.enum(faces)).max(faces.length).optional(),
    views: z.array(z.enum(views)).max(views.length).optional(),
    near: z.array(z.enum(nears)).max(nears.length).optional(),
    calm: z.array(z.enum(calms)).max(calms.length).optional(),
    extras: z.array(z.enum(extras)).max(extras.length).optional(),
    tags: z.array(z.enum(tags)).max(tags.length).optional(),
    date: z.string().refine(isCalendarDate).optional(),
  })
  .refine((f) => !f.monthly || !f.least || f.least <= f.monthly, { path: ['least'] })
export type Preferences = z.infer<typeof finderPreferences>
export function tripsOf(f: Preferences): TripRule[] {
  return f.target
    ? [{ target: f.target, commute: f.commute, changes: f.changes }, ...(f.moreTrips ?? [])]
    : []
}
export function withDestinations(f: Preferences, trips: TripRule[]): Preferences {
  const [first, ...others] = trips
    .filter(
      ({ target: t }, i, a) =>
        a.findIndex(({ target: u }) => u.id === t.id || (u.lat === t.lat && u.lng === t.lng)) === i,
    )
    .slice(0, 3)
  return {
    ...f,
    target: first?.target,
    commute: first?.commute,
    changes: first?.changes,
    moreTrips: others.length ? others : undefined,
  }
}
export function primaryDestination(f: Preferences, target?: DestinationPin): Preferences {
  return withDestinations(
    { ...f, text: undefined },
    target ? [{ target, commute: f.commute ?? 30, changes: f.changes }, ...(f.moreTrips ?? [])] : [],
  )
}
export function withoutDestination(f: Preferences, id: string): Preferences {
  return withDestinations(
    f,
    tripsOf(f).filter((t) => t.target.id !== id),
  )
}
export function selectedValues(f: Preferences, key: MultiKey): readonly string[] {
  return key === 'layouts' && !f.layouts && f.layout ? [f.layout] : (f[key] ?? [])
}
export function toggleValue(f: Preferences, key: MultiKey, value: string): Preferences {
  const old = selectedValues(f, key)
  const next = old.includes(value) ? old.filter((s) => s !== value) : [...old, value]
  return {
    ...f,
    ...(key === 'layouts' ? { layout: undefined } : {}),
    [key]: next.length ? next : undefined,
  }
}
export function preferenceCount(f: Preferences) {
  return (
    multiKeys.reduce((n, k) => n + selectedValues(f, k).length, 0) +
    numberKeys.filter((k) => f[k] !== undefined).length +
    tripsOf(f).length +
    Number(!!f.date) +
    Number(!!f.text)
  )
}
