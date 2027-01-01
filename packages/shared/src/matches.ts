import type { Property, Tag } from './domain.js'
import { jstDate } from './domain.js'
import { type Extra, cityFacts, extras, views } from './cityStock.js'
import { distances, quiet, type Calm, type Near } from './cityWords.js'
import { foldText } from './placeNames.js'
import { schoolTrip } from './rail.js'
import { selectedValues, tripsOf, type MultiKey, type TripRule, type Preferences } from './preferences.js'

const equipment: Partial<Record<Tag, Extra>> = {
  separateBath: 'bath',
  autoLock: 'autolock',
  petsOk: 'pets',
  elevator: 'lift',
  furnished: 'furnished',
  freeInternet: 'net',
  noKeyMoney: 'nokey',
}
const far = { sea: 0, river: 1, park: 2, campus: 3, hospital: 4, rail: 5, road: 6 } as const
const bit = (keys: readonly string[], key: string, bits: number) =>
  keys.includes(key) && !!(bits & (1 << keys.indexOf(key)))
type Stop = Property['stations'][number]
export function stationHas(s: Stop, key: 'lines' | 'stops', value: string) {
  return key === 'stops' ? s.station.nameJa === value : s.line === value || s.station.lines.includes(value)
}
/** Missing building/surrounding measurements are unknown, never asserted as matches. */
export function matchesValue(p: Property, key: MultiKey, value: string): boolean | undefined {
  switch (key) {
    case 'areas':
      return foldText(p.city) === foldText(value)
    case 'lines':
    case 'stops':
      return p.stations.length ? p.stations.some((s) => stationHas(s, key, value)) : undefined
    case 'layouts':
      return p.layout === value
    case 'builds':
      return p.structure ? (p.structure === 'light_steel' ? 'light' : p.structure) === value : undefined
    case 'faces':
      return p.orientation ? p.orientation.toUpperCase() === value : undefined
    case 'tags': {
      if (p.tags.includes(value as Tag)) return true
      // City cards can carry only eight API tags. The original equipment mask retains the tail.
      const field = equipment[value as Tag]
      return field && p.tags.length >= 8 ? matchesValue(p, 'extras', field) : false
    }
  }
  const home = cityFacts(p.id)
  if (!home) return undefined
  switch (key) {
    case 'extras':
      return bit(extras, value, home.extras)
    case 'views':
      return bit(views, value, home.views)
    case 'near': {
      if (value === 'store' || value === 'market') return bit(extras, value, home.extras)
      const radius = distances[value as Near]
      return radius !== undefined && home.far[far[value as keyof typeof far]] <= radius
    }
    case 'calm':
      return home.far[far[value as Calm]] >= quiet[value as Calm]
  }
}
export function buildingAge(p: Property, year: number) {
  return p.builtYear == null ? undefined : Math.max(0, year - p.builtYear)
}
type Trip = ReturnType<typeof schoolTrip>
const cache = new WeakMap<Property, Map<string, Trip>>()
function trip(p: Property, r: TripRule, via?: Stop): Trip {
  const key = [r.target.lat, r.target.lng, r.changes, via?.stationId].join('/')
  let journeys = cache.get(p)
  if (!journeys) cache.set(p, (journeys = new Map()))
  let found = journeys.get(key)
  if (!found) {
    found = schoolTrip(p, r.target, r.changes, via)
    if (journeys.size >= 10) journeys.clear()
    journeys.set(key, found)
  }
  return found
}
export function stationOptions(p: Property, f: Preferences) {
  return p.stations.filter(
    (s) =>
      (!f.walk || s.walkMin <= f.walk) &&
      (!f.stops?.length || f.stops.some((v) => stationHas(s, 'stops', v))) &&
      (!f.lines?.length || f.lines.some((v) => stationHas(s, 'lines', v))),
  )
}
const stationLimited = (f: Preferences) => !!(f.lines?.length || f.stops?.length || f.walk)
export function routeTo(p: Property, r: TripRule, f: Preferences = {}) {
  if (!stationLimited(f)) return trip(p, r)
  const eligible = stationOptions(p, f)
  return eligible.length
    ? eligible.map((s) => trip(p, r, s)).sort((a, b) => a.minutes - b.minutes)[0]
    : undefined
}
export type FoundHome = Property & { routes?: Trip[] }
/** One departure station has to meet walk, line and station requirements together for every trip. */
function travel(p: Property, rules: TripRule[], f: Preferences): FoundHome | undefined {
  const restricted = stationLimited(f)
  const options = restricted ? stationOptions(p, f) : [undefined]
  if (!options.length) return
  let best = Infinity,
    station: Stop | undefined,
    routes: Trip[] = []
  for (const via of options) {
    const list: Trip[] = []
    let total = 0
    for (const rule of rules) {
      const t = trip(p, rule, via)
      if (rule.commute && t.minutes > rule.commute) break
      list.push(t)
      total += t.minutes
    }
    if (list.length !== rules.length) continue
    total += (via?.walkMin ?? 0) * 0.01
    if (total < best) {
      best = total
      station = via
      routes = list
    }
  }
  if (!Number.isFinite(best)) return
  const changed = station && station !== p.stations[0]
  if (!changed && !routes.length) return p
  return {
    ...p,
    ...(changed && station
      ? {
          stations: [station, ...p.stations.filter((s) => s !== station)],
          nearestStation: station.station.nameZh,
          walkMin: station.walkMin,
        }
      : {}),
    trip: routes[0],
    trip2: routes[1],
    routes,
  }
}
export function matchCriteria(f: Preferences, now = Date.now()) {
  const year = Number(jstDate(new Date(now)).slice(0, 4))
  const rules = tripsOf(f)
  const anyOf = (['layouts', 'builds', 'faces', 'areas', 'views'] as const).filter(
    (k) => selectedValues(f, k).length,
  )
  const allOf = (['tags', 'near', 'calm', 'extras'] as const).filter((k) => f[k]?.length)
  return (p: Property): FoundHome | undefined => {
    if (f.size && p.sizeSqm < f.size) return
    if (f.age && (buildingAge(p, year) ?? Infinity) > f.age) return
    if (f.floor && p.floor < f.floor) return
    if (f.least && p.monthly < f.least) return
    for (const k of anyOf) if (!selectedValues(f, k).some((v) => matchesValue(p, k, v))) return
    for (const k of allOf) if (!selectedValues(f, k).every((v) => matchesValue(p, k, v))) return
    return rules.length || stationLimited(f) ? travel(p, rules, f) : p
  }
}
