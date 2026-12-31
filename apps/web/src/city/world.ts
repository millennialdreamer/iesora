import { railNet, type RailStop } from '@iesora/shared'
import { areas as areaRows, ground as groundRows } from './ground.data'
import { homes as homeRows } from './homes.data'
import { tracks } from './tracks.data'

/** Map units: a zoom-12 tile is 2048 wide, one unit is about 3.9 m. The city is 6 by 4 tiles. */
export const TILE = 2048
export const COLS = 6
export const ROWS = 4
export const METRES = 7951 / TILE
const X0 = 3634,
  Y0 = 1611
export type XY = [x: number, y: number]
export function toXY(lat: number, lng: number): XY {
  const s = Math.sin((lat * Math.PI) / 180)
  return [
    (((lng + 180) / 360) * 4096 - X0) * TILE,
    ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 4096 - Y0) * TILE,
  ]
}
export function toPoint(x: number, y: number) {
  const n = Math.PI * (1 - (2 * (y / TILE + Y0)) / 4096)
  return { lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI, lng: ((x / TILE + X0) / 4096) * 360 - 180 }
}
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const digit = new Int8Array(128)
;[...B].forEach((c, i) => (digit[c.charCodeAt(0)] = i))
export function unpack(s: string) {
  const out: number[] = []
  let v = 0,
    shift = 0
  for (let i = 0; i < s.length; i++) {
    const c = digit[s.charCodeAt(i)]!
    v += (c & 31) << shift
    if (c & 32) shift += 5
    else {
      out.push(v & 1 ? -(v >> 1) : v >> 1)
      v = shift = 0
    }
  }
  return out
}
export function unpackLines(s: string): XY[][] {
  return s
    .split(' ')
    .filter(Boolean)
    .map((part) => {
      const n = unpack(part),
        line: XY[] = []
      let x = 0,
        y = 0
      for (let i = 0; i < n.length; i += 2) line.push([(x += n[i]!), (y += n[i + 1]!)])
      return line
    })
}
export type GroundLayer = keyof typeof groundRows
export const groundOf = (layer: GroundLayer, tile: number) =>
  groundRows[layer][tile]!.split('\n').map(unpackLines)

export const layouts = ['1R', '1K', '1DK', '1LDK', '2K', '2LDK', '3LDK'] as const
export const faces = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export const views = ['sea', 'river', 'park', 'tower', 'skytree', 'fuji'] as const
export const extras = [
  'bath',
  'balcony',
  'pets',
  'lift',
  'aircon',
  'autolock',
  'net',
  'nokey',
  'furnished',
  'store',
  'market',
  'bike',
] as const
export const builds = ['wood', 'light', 'steel', 'rc', 'src'] as const
export type Face = (typeof faces)[number]
export type View = (typeof views)[number]
export type Extra = (typeof extras)[number]
export type Build = (typeof builds)[number]
export type LayoutKind = (typeof layouts)[number]

export type CityHome = {
  id: number
  x: number
  y: number
  area: number
  rent: number
  fee: number
  monthly: number
  layout: number
  sqm: number
  build: number
  built: number
  floor: number
  floors: number
  face: number
  views: number
  extras: number
  /** Metres to the nearest sea, river, park, campus, hospital, open railway and big road. */
  far: [
    sea: number,
    river: number,
    park: number,
    campus: number,
    hospital: number,
    rail: number,
    road: number,
  ]
  stops: { stop: number; walk: number }[]
}
export type Area = {
  name: string
  x: number
  y: number
  rings: XY[][]
  box: [number, number, number, number]
}
export type Edge = {
  a: number
  b: number
  line: number
  /** The bent track between the two stations, from a to b. */
  path: XY[]
}
export type World = {
  homes: CityHome[]
  areas: Area[]
  stops: (RailStop & { x: number; y: number; id: number; lines: number[] })[]
  lines: string[]
  edges: Edge[]
  /** Edge number by line and stations. */
  edgeAt: Map<string, number>
}
export const edgeKey = (line: number, a: number, b: number) =>
  line + ':' + Math.min(a, b) + '-' + Math.max(a, b)
let made: World | undefined
export function world(): World {
  if (made) return made
  const homes = homeRows.split(' ').map((row, id): CityHome => {
    const n = unpack(row)
    const stops = Array.from({ length: n[21]! }, (_, i) => ({ stop: n[22 + i * 2]!, walk: n[23 + i * 2]! }))
    const rent = n[3]! * 1000,
      fee = n[4]! * 1000
    return {
      id,
      x: n[0]!,
      y: n[1]!,
      area: n[2]!,
      rent,
      fee,
      monthly: rent + fee,
      layout: n[5]!,
      sqm: n[6]! / 10,
      build: n[7]!,
      built: n[8]! + 1980,
      floor: n[9]!,
      floors: n[10]!,
      face: n[11]!,
      views: n[12]!,
      extras: n[13]!,
      far: n.slice(14, 21).map((v) => v * 10) as CityHome['far'],
      stops,
    }
  })
  const areas = areaRows.map(({ name, x, y, shape }): Area => {
    const rings = unpackLines(shape),
      all = rings.flat()
    const xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1])
    return { name, x, y, rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
  })
  const net = railNet()
  const stops = net.stops.map((s, id) => {
    const [x, y] = toXY(s.lat, s.lng)
    return { ...s, x, y, id, lines: [...new Set(net.links[id]!.map((l) => l.line))] }
  })
  const edges: Edge[] = [],
    edgeAt = new Map<string, number>()
  const beside = new Map<string, number[]>()
  net.links.forEach((links, a) => {
    for (const { to, line } of links) {
      const k = line + ':' + a
      beside.set(k, [...(beside.get(k) ?? []), to])
    }
  })
  /** Where a train is heading as it passes a station, so the track bends instead of turning a corner. */
  const heading = (line: number, at: number, to: number): XY => {
    const s = stops[at]!,
      t = stops[to]!,
      rest = (beside.get(line + ':' + at) ?? []).filter((n) => n !== to)
    const go = Math.hypot(t.x - s.x, t.y - s.y) || 1
    let best: XY = [(t.x - s.x) / go, (t.y - s.y) / go],
      score = 0.2
    for (const n of rest) {
      const p = stops[n]!,
        d = Math.hypot(s.x - p.x, s.y - p.y) || 1
      const u: XY = [(s.x - p.x) / d, (s.y - p.y) / d]
      const along = u[0] * ((t.x - s.x) / go) + u[1] * ((t.y - s.y) / go)
      if (along > score) {
        score = along
        const vx = u[0] + (t.x - s.x) / go,
          vy = u[1] + (t.y - s.y) / go,
          v = Math.hypot(vx, vy) || 1
        best = [vx / v, vy / v]
      }
    }
    return best
  }
  net.links.forEach((links, a) => {
    for (const { to: b, line } of links) {
      if (a > b || edgeAt.has(edgeKey(line, a, b))) continue
      // The real track where the map has one, otherwise a bend drawn from the stations around it.
      const real = tracks[edgeKey(line, a, b)]
      if (real) {
        const n = unpack(real),
          path: XY[] = []
        let x = 0,
          y = 0
        for (let i = 0; i < n.length; i += 2) path.push([(x += n[i]!) / 4, (y += n[i + 1]!) / 4])
        edgeAt.set(edgeKey(line, a, b), edges.push({ a, b, line, path }) - 1)
        continue
      }
      const s = stops[a]!,
        t = stops[b]!,
        len = Math.hypot(t.x - s.x, t.y - s.y) / 3
      const [ux, uy] = heading(line, a, b),
        [vx, vy] = heading(line, b, a)
      const n = Math.max(2, Math.min(12, Math.round(len / 25)))
      const path = Array.from({ length: n + 1 }, (_, i): XY => {
        const k = i / n,
          q = 1 - k
        const w = [q * q * q, 3 * q * q * k, 3 * q * k * k, k * k * k] as const
        return [
          w[0] * s.x + w[1] * (s.x + ux * len) + w[2] * (t.x + vx * len) + w[3] * t.x,
          w[0] * s.y + w[1] * (s.y + uy * len) + w[2] * (t.y + vy * len) + w[3] * t.y,
        ]
      })
      edgeAt.set(edgeKey(line, a, b), edges.push({ a, b, line, path }) - 1)
    }
  })
  // Real tracks may stop at either end of a platform; the next stretch is carried on to where the last one stopped.
  const ends = new Map<string, XY>()
  for (const e of edges)
    for (const last of [false, true]) {
      const key = e.line + ':' + (last ? e.b : e.a),
        p = e.path[last ? e.path.length - 1 : 0]!,
        q = ends.get(key)
      if (!q) ends.set(key, p)
      else if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) e.path[last ? 'push' : 'unshift'](q)
    }
  return (made = { homes, areas, stops, lines: net.lines, edges, edgeAt })
}
export function insideArea(a: Area, x: number, y: number) {
  if (x < a.box[0] || y < a.box[1] || x > a.box[2] || y > a.box[3]) return false
  let odd = false
  for (const ring of a.rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [px, py] = ring[i]!,
        [qx, qy] = ring[j]!
      if (py > y !== qy > y && x < ((qx - px) * (y - py)) / (qy - py) + px) odd = !odd
    }
  return odd
}
/** Metres from a point to the edge of a shape made of lines. */
export function metresTo(lines: XY[][], x: number, y: number) {
  let best = Infinity
  for (const l of lines)
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1]!,
        [bx, by] = l[i]!
      const dx = bx - ax,
        dy = by - ay
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
      const d = (ax + dx * k - x) ** 2 + (ay + dy * k - y) ** 2
      if (d < best) best = d
    }
  return Math.sqrt(best) * METRES
}
