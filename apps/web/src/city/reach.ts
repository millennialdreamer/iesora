import { commute, railNet } from '@iesora/shared'
import { edgeKey, world } from './world'

/** 0 is direct, then one or two changes, and 3 stands for any number. */
export type Changes = 0 | 1 | 2 | 3
type Point = { lat: number; lng: number }
const WAIT = 3,
  CHANGE = 5,
  LAYERS = 4
export type Reach = {
  /** Minutes from each station's gate to the destination's door, allowing up to that many changes. */
  minutes: Float32Array[]
  /** The best state to start from at each station. */
  start: Int32Array[]
  cost: Float32Array
  next: Int32Array
}
type Rail = { at: Int32Array; line: Int32Array; of: number[][]; byLine: Map<string, number> }
let rail: Rail | undefined
/** One state for each line at each station. */
function states(): Rail {
  if (rail) return rail
  const at: number[] = [],
    line: number[] = [],
    byLine = new Map<string, number>()
  const of = world().stops.map((s) =>
    s.lines.map((l) => {
      byLine.set(s.id + '/' + l, at.length)
      line.push(l)
      return at.push(s.id) - 1
    }),
  )
  return (rail = { at: Int32Array.from(at), line: Int32Array.from(line), of, byLine })
}
const memo = new Map<string, Reach>()
/**
 * Shortest trips from everywhere to one place, kept apart by the number of changes. A direct train that takes
 * 34 minutes and a 26 minute trip with a change are both answers, so both have to survive the search.
 */
export function reach(to: Point): Reach {
  const id = to.lat.toFixed(5) + ',' + to.lng.toFixed(5)
  const ready = memo.get(id)
  if (ready) return ready
  const net = railNet(),
    { at, line, of, byLine } = states(),
    N = at.length
  const cost = new Float32Array(N * LAYERS).fill(Infinity),
    next = new Int32Array(N * LAYERS).fill(-1),
    done = new Uint8Array(N * LAYERS)
  // Whole-minute buckets of a tenth: costs are small, so this beats a heap and stays simple.
  const buckets: number[][] = []
  const offer = (s: number, layer: number, c: number, from: number) => {
    const k = layer * N + s
    if (layer >= LAYERS || c >= cost[k]! || c > 150) return
    cost[k] = c
    next[k] = from
    ;(buckets[Math.floor(c * 10)] ??= []).push(k)
  }
  net.stops
    .map((s, i) => ({ i, walk: commute(s, to).walkMin }))
    .filter((s) => of[s.i]!.length)
    .sort((a, b) => a.walk - b.walk)
    .filter((s, i) => s.walk <= 20 || i < 2)
    .forEach(({ i, walk }) => of[i]!.forEach((s) => offer(s, 0, walk, -1)))
  for (let b = 0; b < buckets.length; b++) {
    const row = buckets[b]
    if (!row) continue
    for (let q = 0; q < row.length; q++) {
      const k = row[q]!
      if (done[k]) continue
      done[k] = 1
      const layer = Math.floor(k / N),
        s = k % N,
        c = cost[k]!,
        stop = at[s]!,
        own = line[s]!
      for (const l of net.links[stop]!)
        if (l.line === own) offer(byLine.get(l.to + '/' + own)!, layer, c + l.cost, k)
      for (const other of of[stop]!)
        if (other !== s) {
          const free = net.direct.has(line[other]! + '>' + own + '@' + net.stops[stop]!.ja)
          offer(other, layer + (free ? 0 : 1), c + (free ? 0.5 : CHANGE), k)
        }
      for (const w of net.walks[stop]!)
        for (const other of of[w.to]!)
          if (net.lines[line[other]!] !== net.lines[own]) offer(other, layer + 1, c + w.cost + WAIT, k)
    }
  }
  const minutes: Float32Array[] = [],
    start: Int32Array[] = []
  for (let layer = 0; layer < LAYERS; layer++) {
    const m = Float32Array.from(minutes[layer - 1] ?? new Float32Array(of.length).fill(Infinity)),
      s = Int32Array.from(start[layer - 1] ?? new Int32Array(of.length).fill(-1))
    of.forEach((list, stop) =>
      list.forEach((x) => {
        const c = cost[layer * N + x]! + WAIT
        if (c < m[stop]! - 0.01) {
          m[stop] = c
          s[stop] = layer * N + x
        }
      }),
    )
    minutes.push(m)
    start.push(s)
  }
  const result = { minutes, start, cost, next }
  if (memo.size > 40) memo.clear()
  memo.set(id, result)
  return result
}
export type Leg = { line: number; from: number; to: number; minutes: number; edges: number[] }
/** The trains taken from a station, in the order they are taken. */
export function legsFrom(r: Reach, stop: number, changes: Changes): Leg[] {
  const { at, line } = states(),
    { edgeAt } = world(),
    N = at.length,
    legs: Leg[] = []
  let k = r.start[changes]![stop]!
  while (k >= 0) {
    const n = r.next[k]!
    if (n < 0) break
    const s = k % N,
      t = n % N
    if (line[s] === line[t] && at[s] !== at[t]) {
      const step = r.cost[k]! - r.cost[n]!,
        edge = edgeAt.get(edgeKey(line[s]!, at[s]!, at[t]!))!
      const last = legs.at(-1)
      if (last && last.line === line[s] && last.to === at[s]) {
        last.to = at[t]!
        last.minutes += step
        last.edges.push(edge)
      } else legs.push({ line: line[s]!, from: at[s]!, to: at[t]!, minutes: step, edges: [edge] })
    }
    k = n
  }
  return legs
}
/** A stretch of track worth lighting, with the minutes left to the destination at its near and far end. */
export type LitEdge = { edge: number; near: number; far: number; flip: boolean }
/** Every stretch that some trip within the limit really uses. */
export function litEdges(r: Reach, limit: number, changes: Changes): LitEdge[] {
  const { at, line } = states(),
    { edgeAt, edges } = world(),
    N = at.length
  const out = new Map<number, LitEdge>(),
    seen = new Uint8Array(r.next.length)
  r.minutes[changes]!.forEach((m, stop) => {
    if (m + 1 > limit) return
    let k = r.start[changes]![stop]!
    while (k >= 0 && !seen[k]) {
      seen[k] = 1
      const n = r.next[k]!
      if (n < 0) break
      const s = k % N,
        t = n % N
      if (line[s] === line[t] && at[s] !== at[t]) {
        const edge = edgeAt.get(edgeKey(line[s]!, at[s]!, at[t]!))!
        const old = out.get(edge)
        if (!old || old.far > r.cost[k]!)
          out.set(edge, { edge, near: r.cost[n]!, far: r.cost[k]!, flip: edges[edge]!.a !== at[t] })
      }
      k = n
    }
  })
  return [...out.values()]
}
