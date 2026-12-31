import type { Lang, Property, School } from './domain.js'
import { matchHomes } from './find.js'
import { railNet } from './rail.js'

/** One home for each window direction, so the plans differ. */
export const varied = (homes: Property[], n: number) => {
  const seen = new Set<string>(),
    out: Property[] = []
  for (const p of homes) {
    const key = (p.orientation ?? '') + (out.length >= 4 ? p.id : '')
    if (!seen.has(key)) out.push(p)
    seen.add(key)
    if (out.length === n) break
  }
  return out
}
type Stop = { name: string; rent: number; minutes: number }
/** Direct lines to the school, with the lowest rent near each station on the way. */
export function routes(homes: Property[], school: School) {
  const lines = new Map<string, Map<string, Stop>>()
  for (const p of matchHomes(homes, { schools: [school], mode: 'all' })) {
    const legs = p.trip?.rail?.legs
    if (!legs?.length || !p.trip) continue
    const last = legs[legs.length - 1]!
    if (legs.length > 1) continue
    const stops = lines.get(last.line) ?? new Map<string, Stop>()
    lines.set(last.line, stops)
    const old = stops.get(last.from)
    stops.set(last.from, {
      name: last.from,
      rent: Math.min(old?.rent ?? Infinity, p.monthly),
      minutes: Math.min(old?.minutes ?? Infinity, p.trip.minutes),
    })
  }
  return [...lines]
    .map(([line, stops]) => ({
      line,
      stops: [...stops.values()].sort((a, b) => a.minutes - b.minutes).slice(0, 5),
    }))
    .sort((a, b) => b.stops.length - a.stops.length)
    .slice(0, 3)
}
export const stationName = (name: string, lang: Lang) =>
  (lang === 'en' && railNet().stops.find((s) => s.ja === name)?.en) || name
