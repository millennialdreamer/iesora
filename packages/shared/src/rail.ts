import { railLines, railStations } from './railData.js'
import { commute } from './rentalMath.js'

type Point = { lat: number; lng: number }
export type RailStop = Point & { ja: string; en: string }
export type RailLeg = { line: string; from: string; to: string }
export type RailTrip = {
  /** Door to door, including the walk at both ends and an average wait. */
  minutes: number
  transfers: number
  walkMin: number
  legs: RailLeg[]
  estimated: true
}
const WAIT = 3
const CHANGE = 5
const hop = (km: number) => 0.7 + km * 1.15
/** Trains that keep running past the boundary station, so nobody changes there. */
const through: [string, string, string][] = [
  ['東京メトロ東西線', '中央・総武線各駅停車', '中野'],
  ['東京メトロ半蔵門線', '東急田園都市線', '渋谷'],
  ['東京メトロ副都心線', '東急東横線', '渋谷'],
  ['東京メトロ副都心線', '東武東上線', '和光市'],
  ['東京メトロ有楽町線', '東武東上線', '和光市'],
  ['東京メトロ有楽町線', '西武有楽町線', '小竹向原'],
  ['東京メトロ副都心線', '西武有楽町線', '小竹向原'],
  ['東京メトロ千代田線', '小田急小田原線', '代々木上原'],
  ['東京メトロ千代田線', '常磐線', '綾瀬'],
  ['東京メトロ日比谷線', '東武伊勢崎線', '北千住'],
  ['東京メトロ半蔵門線', '東武伊勢崎線', '押上'],
  ['東京メトロ南北線', '東急目黒線', '目黒'],
  ['都営地下鉄三田線', '東急目黒線', '目黒'],
  ['都営地下鉄新宿線', '京王新線', '新宿'],
  ['京王新線', '京王線', '笹塚'],
  ['京王線', '京王相模原線', '調布'],
  ['京王線', '京王高尾線', '北野'],
  ['都営地下鉄浅草線', '京急本線', '泉岳寺'],
  ['都営地下鉄浅草線', '京成押上線', '押上'],
  ['埼京線', 'りんかい線', '大崎'],
]
type Link = { to: number; line: number; cost: number }
type Net = {
  stops: RailStop[]
  lines: string[]
  links: Link[][]
  walks: { to: number; cost: number }[][]
  direct: Set<string>
}
const km = (a: Point, b: Point) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 90.4)
let net: Net | undefined
export function railNet(): Net {
  if (net) return net
  const stops = railStations.split('\n').map((row) => {
    const [ja = '', en = '', lat, lng] = row.split('|')
    return { ja, en, lat: Number(lat), lng: Number(lng) }
  })
  const links: Link[][] = stops.map(() => []),
    lines: string[] = []
  railLines.split('\n').forEach((row, line) => {
    const [name = '', edges = ''] = row.split('|')
    lines.push(name)
    for (const pair of edges.split(',')) {
      const [a, b] = pair.split('-').map(Number) as [number, number]
      const cost = hop(km(stops[a]!, stops[b]!))
      links[a]!.push({ to: b, line, cost })
      links[b]!.push({ to: a, line, cost })
    }
  })
  // Nearby stations with different names are often used as one interchange.
  const walks = stops.map((a, i) =>
    stops.flatMap((b, j) => {
      const d = i === j ? 9 : km(a, b)
      return d < 0.6 ? [{ to: j, cost: commute(a, b).walkMin }] : []
    }),
  )
  const direct = new Set(
    through.flatMap(([a, b, at]) => {
      const x = lines.indexOf(a),
        y = lines.indexOf(b)
      return [x + '>' + y + '@' + at, y + '>' + x + '@' + at]
    }),
  )
  return (net = { stops, lines, links, walks, direct })
}
type Label = { cost: number; transfers: number; next?: string; at: number; line: number }
export type RailReach = { minutes: Float64Array; labels: Map<string, Label>; best: (string | undefined)[] }
const memo = new Map<string, RailReach>()
class Heap {
  private rows: [number, string][] = []
  get size() {
    return this.rows.length
  }
  push(cost: number, key: string) {
    const r = this.rows
    let i = r.push([cost, key]) - 1
    while (i) {
      const up = (i - 1) >> 1
      if (r[up]![0] <= cost) break
      r[i] = r[up]!
      i = up
    }
    r[i] = [cost, key]
  }
  pop() {
    const r = this.rows,
      top = r[0]!,
      last = r.pop()!
    if (r.length) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= r.length) break
        if (c + 1 < r.length && r[c + 1]![0] < r[c]![0]) c++
        if (r[c]![0] >= last[0]) break
        r[i] = r[c]!
        i = c
      }
      r[i] = last
    }
    return top
  }
}
/** Shortest trips from every station to one destination. Lines are treated as two-way. */
export type TransferLimit = 0 | 1 | 2
export function railReach(to: Point, limit?: TransferLimit): RailReach {
  const id = to.lat.toFixed(5) + ',' + to.lng.toFixed(5) + '/' + (limit ?? '*')
  const ready = memo.get(id)
  if (ready) return ready
  const { stops, links, walks, lines, direct } = railNet()
  const labels = new Map<string, Label>(),
    heap = new Heap(),
    done = new Set<string>()
  const offer = (at: number, line: number, cost: number, transfers: number, next?: string) => {
    if (limit !== undefined && transfers > limit) return
    // Keep a slower direct route alive even if a faster one already used its transfer allowance.
    const key = at + '/' + line + (limit === undefined ? '' : '/' + transfers),
      old = labels.get(key)
    if (old && old.cost <= cost) return
    labels.set(key, { cost, transfers, next, at, line })
    heap.push(cost, key)
  }
  const near = stops
    .map((s, i) => ({ i, walk: commute(s, to).walkMin }))
    .sort((a, b) => a.walk - b.walk)
    .filter((s, i) => s.walk <= 25 || i < 2)
  for (const { i, walk } of near)
    for (const line of new Set(links[i]!.map((l) => l.line))) offer(i, line, walk, 0)
  while (heap.size) {
    const [, key] = heap.pop()
    if (done.has(key)) continue
    done.add(key)
    const now = labels.get(key)!
    for (const l of links[now.at]!) {
      if (l.line === now.line) offer(l.to, l.line, now.cost + l.cost, now.transfers, key)
      else {
        const free = direct.has(l.line + '>' + now.line + '@' + stops[now.at]!.ja)
        offer(now.at, l.line, now.cost + (free ? 0.5 : CHANGE), now.transfers + (free ? 0 : 1), key)
      }
    }
    for (const w of walks[now.at]!)
      for (const line of new Set(links[w.to]!.map((l) => l.line)))
        if (lines[line] !== lines[now.line])
          offer(w.to, line, now.cost + w.cost + WAIT, now.transfers + 1, key)
  }
  const minutes = new Float64Array(stops.length).fill(Infinity),
    best: (string | undefined)[] = []
  for (const [key, l] of labels)
    if (l.cost + WAIT < minutes[l.at]!) {
      minutes[l.at] = l.cost + WAIT
      best[l.at] = key
    }
  const result = { minutes, labels, best }
  if (memo.size >= 16) memo.clear()
  memo.set(id, result)
  return result
}
// Bound the search to the 2.2 km catchment without changing tie order or the exact distance test.
let railGrid: Map<string, number[]> | undefined
function nearbyStops(p: Point) {
  const key = (a: number, b: number) => a + ',' + b
  if (!railGrid) {
    const grid = new Map<string, number[]>()
    railNet().stops.forEach((s, i) => {
      const cell = key(Math.floor(s.lat * 40), Math.floor(s.lng * 40))
      const rows = grid.get(cell) ?? []
      rows.push(i)
      grid.set(cell, rows)
    })
    railGrid = grid
  }
  const result: number[] = []
  const a = Math.floor(p.lat * 40),
    b = Math.floor(p.lng * 40)
  for (let i = a - 1; i <= a + 1; i++)
    for (let j = b - 1; j <= b + 1; j++) result.push(...(railGrid.get(key(i, j)) ?? []))
  return result.sort((x, y) => x - y)
}
type Origin = Point & { stations?: { walkMin: number; station: { nameJa: string } & Point }[] }
/** Estimated door-to-door trip. Returns undefined when walking alone is quicker. */
export function railTrip(
  from: Origin,
  to: Point,
  limit?: TransferLimit,
  via?: NonNullable<Origin['stations']>[number],
): RailTrip | undefined {
  const { stops, lines } = railNet(),
    { minutes, labels, best } = railReach(to, limit)
  let start = -1,
    walk = 0,
    total = Infinity
  nearbyStops(from).forEach((i) => {
    const s = stops[i]!
    if (via ? s.ja !== via.station.nameJa || km(s, via.station) > 0.9 : km(s, from) > 2.2) return
    const listed = via?.walkMin ?? from.stations?.find((x) => x.station.nameJa === s.ja)?.walkMin
    const w = listed ?? commute(from, s).walkMin
    if (!via && w > 25) return
    if (w + minutes[i]! < total) {
      total = w + minutes[i]!
      start = i
      walk = w
    }
  })
  if (start < 0 || commute(from, to).walkMin <= total) return undefined
  const legs: RailLeg[] = []
  let key = best[start]
  const transfers = labels.get(key!)!.transfers
  while (key) {
    const l = labels.get(key)!,
      name = lines[l.line]!,
      last = legs[legs.length - 1]
    if (last?.line === name) last.to = stops[l.at]!.ja
    else legs.push({ line: name, from: stops[l.at]!.ja, to: stops[l.at]!.ja })
    key = l.next
  }
  return {
    minutes: Math.round(total),
    transfers,
    walkMin: walk,
    legs: legs.filter((l) => l.from !== l.to),
    estimated: true,
  }
}
/** The quicker of walking and taking the train. */
export function schoolTrip(
  from: Origin,
  to: Point,
  limit?: TransferLimit,
  via?: NonNullable<Origin['stations']>[number],
) {
  const rail = railTrip(from, to, limit, via)
  return { minutes: rail?.minutes ?? commute(from, to).walkMin, rail }
}
/** Circles that together show where a home can be within the given minutes. */
export function reachCircles(to: Point, limit: number) {
  const { stops } = railNet(),
    { minutes } = railReach(to)
  return stops
    .map((s, i) => ({ lat: s.lat, lng: s.lng, left: Math.min(15, limit - minutes[i]!) }))
    .filter((c) => c.left >= 2)
    .concat({ lat: to.lat, lng: to.lng, left: Math.min(limit, 30) })
    .map(({ lat, lng, left }) => ({ lat, lng, meters: Math.round((left * 80) / 1.3) }))
}
