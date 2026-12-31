import { names, spots } from './around.data'
import { brands, kinds, type Kind } from './brands'
import { METRES, unpack, world, type CityHome } from './world'

export type Place = {
  key: string
  kind: Kind | 'station'
  /** Position in the list of signs, from 1. 0 means there is no known sign. */
  brand: number
  name: string
  x: number
  y: number
  metres: number
  walk: number
  stop?: number
}
/** Streets are not straight, so a walk is longer than the line on the map. */
export const walkOf = (metres: number) => Math.max(1, Math.round((metres * 1.3) / 80))
let all: { x: number; y: number; kind: number; brand: number; name: string }[] | undefined
function places() {
  if (all) return all
  const n = unpack(spots),
    words = names.split('|')
  let x = 0,
    y = 0,
    at = 0
  all = []
  for (let i = 0; i < n.length; i += 4) {
    x += n[i]!
    y += n[i + 1]!
    const brand = n[i + 3]!
    all.push({
      x: x / 2,
      y: y / 2,
      kind: n[i + 2]!,
      brand,
      name: brand ? brands[brand - 1]!.name : words[at++]!,
    })
  }
  return all
}
/** Everything useful within reach of a point, nearest first. */
export function around(at: { x: number; y: number }, metres = 500): Place[] {
  const r = metres / METRES,
    out: Place[] = []
  places().forEach((p, i) => {
    if (Math.abs(p.y - at.y) > r || Math.abs(p.x - at.x) > r) return
    const d = Math.hypot(p.x - at.x, p.y - at.y)
    if (d > r) return
    const m = Math.round(d * METRES)
    out.push({ ...p, key: 'p' + i, kind: kinds[p.kind]!, metres: m, walk: walkOf(m) })
  })
  for (const s of world().stops) {
    const d = Math.hypot(s.x - at.x, s.y - at.y)
    if (d > r || !s.lines.length) continue
    const m = Math.round(d * METRES)
    out.push({
      key: 's' + s.id,
      kind: 'station',
      brand: 0,
      name: s.ja,
      x: s.x,
      y: s.y,
      metres: m,
      walk: walkOf(m),
      stop: s.id,
    })
  }
  return out.sort((a, b) => a.metres - b.metres)
}
export const nearby = (h: CityHome) => around(h)
