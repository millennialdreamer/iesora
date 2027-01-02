import { cityHomes, type CityHome } from './cityStock.js'
import { cityNumber } from './listingId.js'
import type { Client } from './client.js'
import type { Property } from './domain.js'

/** The compressed legacy fixture remains the address book for old links. Selection never changes an ID. */
let subset: readonly number[] | undefined
export function featuredCityNumbers() {
  if (subset) return subset
  const source = cityHomes()
  const take = new Set([0, 528, 546, source.length - 1])
  const stops = new Set<number>()
  // Include a home at every station, then cover short walks, different price bands, larger flats and views.
  const score = (h: CityHome) =>
    (h.views ? 1.1 : 0) +
    (h.extras & 128 ? 0.2 : 0) +
    (h.sqm >= 17 ? 0.5 : -2) +
    (h.stops[0]!.walk <= 8 ? 0.3 : 0) +
    (Math.imul(h.id + 73, 2654435761) >>> 0) / 4294967296
  const ranked = source.slice().sort((a, b) => score(b) - score(a) || a.id - b.id)
  for (const h of ranked) {
    const stop = h.stops[0]!.stop
    if (!stops.has(stop) && take.size < 728) {
      stops.add(stop)
      take.add(h.id)
    }
  }
  const categories = new Map<string, number[]>()
  for (const h of ranked) {
    if (take.has(h.id) || h.sqm < 16) continue
    const k = [h.layout, Math.min(5, Math.floor(h.monthly / 25000)), h.face % 2].join('-')
    if (!categories.has(k)) categories.set(k, [])
    categories.get(k)!.push(h.id)
  }
  for (let i = 0; take.size < 728 && i < ranked.length; i++)
    for (const bucket of categories.values())
      if (bucket[i] !== undefined && take.size < 728) take.add(bucket[i]!)
  if (take.size !== 728) throw Error('Incomplete demo inventory')
  subset = Object.freeze([...take].sort((a, b) => a - b))
  return subset
}

/** Old saved and visited units stay addressable without re-adding them to recommendations. */
export function priorSamples(ids: Iterable<string>) {
  return [...new Set(ids)].filter((id) => {
    const n = cityNumber(id)
    return n !== undefined && !featuredCityNumbers().includes(n)
  })
}
export async function recoverSamples(api: Pick<Client, 'property'>, ids: string[]) {
  const result: Property[] = []
  for (let i = 0; i < ids.length; i += 8) {
    const batch = await Promise.all(
      ids.slice(i, i + 8).map((id) => api.property(id).catch(() => undefined)),
    )
    for (const p of batch) if (p) result.push(p)
  }
  return result
}
