import { reach, type Changes, type Reach } from './reach'
import {
  builds,
  extras,
  faces,
  insideArea,
  layouts,
  metresTo,
  toXY,
  views,
  world,
  type Build,
  type CityHome,
  type Extra,
  type Face,
  type LayoutKind,
  type View,
} from './world'

export const nears = ['sea', 'river', 'park', 'campus', 'hospital', 'store', 'market'] as const
export type Near = (typeof nears)[number]
export const calms = ['rail', 'road'] as const
export type Calm = (typeof calms)[number]
export type Dest = { name: string; lat: number; lng: number; max: number; changes: Changes }
/** 0 shows only full matches, 1 lets a home be a little off, 2 is generous. */
export type Slack = 0 | 1 | 2
export type Want = {
  areas: string[]
  lines: string[]
  stops: string[]
  dests: Dest[]
  walk?: number
  budget?: number
  least?: number
  layouts: LayoutKind[]
  sqm?: number
  builds: Build[]
  age?: number
  floor?: number
  faces: Face[]
  views: View[]
  near: Near[]
  calm: Calm[]
  extras: Extra[]
  /** Conditions that may not bend. */
  must: Facet[]
  slack: Slack
}
export const facets = [
  'area',
  'line',
  'stop',
  'trip',
  'walk',
  'budget',
  'layout',
  'sqm',
  'build',
  'age',
  'floor',
  'face',
  'view',
  'near',
  'calm',
  'extra',
] as const
export type Facet = (typeof facets)[number]
export const bit = (f: Facet) => 1 << facets.indexOf(f)
export const nothing: Want = {
  areas: [],
  lines: [],
  stops: [],
  dests: [],
  layouts: [],
  builds: [],
  faces: [],
  views: [],
  near: [],
  calm: [],
  extras: [],
  must: [],
  slack: 1,
}
export const isSet = (w: Want, f: Facet): boolean =>
  ({
    area: w.areas.length > 0,
    line: w.lines.length > 0,
    stop: w.stops.length > 0,
    trip: w.dests.length > 0,
    walk: w.walk !== undefined,
    budget: w.budget !== undefined || w.least !== undefined,
    layout: w.layouts.length > 0,
    sqm: w.sqm !== undefined,
    build: w.builds.length > 0,
    age: w.age !== undefined,
    floor: w.floor !== undefined,
    face: w.faces.length > 0,
    view: w.views.length > 0,
    near: w.near.length > 0,
    calm: w.calm.length > 0,
    extra: w.extras.length > 0,
  })[f]
export function without(w: Want, f: Facet): Want {
  const empty: Record<Facet, Partial<Want>> = {
    area: { areas: [] },
    line: { lines: [] },
    stop: { stops: [] },
    trip: { dests: [] },
    walk: { walk: undefined },
    budget: { budget: undefined, least: undefined },
    layout: { layouts: [] },
    sqm: { sqm: undefined },
    build: { builds: [] },
    age: { age: undefined },
    floor: { floor: undefined },
    face: { faces: [] },
    view: { views: [] },
    near: { near: [] },
    calm: { calm: [] },
    extra: { extras: [] },
  }
  return { ...w, ...empty[f], must: w.must.filter((m) => m !== f) }
}

/* How far off a home is. 0 fits, up to 1 is close enough to glow, above 1 is out. */
const OUT = 4
const over = (value: number, limit: number, room: number) =>
  value <= limit
    ? 0
    : value - limit <= room
      ? 0.12 + (0.88 * (value - limit)) / room
      : // Out of reach, but some are further out than others.
        1.9 + Math.min(6, (value - limit) / room)
/** Concrete and steel-reinforced concrete are close relatives; wood and concrete are not. */
const buildGap = (a: number, b: number) => [0, 0.3, 0.55, 0.7, 0.8][Math.abs(a - b)]!
const roomGap = [
  // 1R 1K 1DK 1LDK 2K 2LDK 3LDK
  [0, 0.25, 0.6, 0.85, 0.85, OUT, OUT],
  [0.35, 0, 0.35, 0.7, 0.7, OUT, OUT],
  [0.8, 0.45, 0, 0.35, 0.4, 0.85, OUT],
  [OUT, 0.85, 0.35, 0, 0.4, 0.45, 0.85],
  [OUT, 0.85, 0.45, 0.35, 0, 0.45, 0.85],
  [OUT, OUT, 0.85, 0.5, 0.5, 0, 0.35],
  [OUT, OUT, OUT, 0.85, 0.85, 0.4, 0],
]
const farIndex: Partial<Record<Near, number>> = { sea: 0, river: 1, park: 2, campus: 3, hospital: 4 }
/** How close counts as "nearby", in metres. */
export const nearLimit: Partial<Record<Near, number>> = {
  sea: 1000,
  river: 400,
  park: 400,
  campus: 800,
  hospital: 800,
}
export const calmLimit: Record<Calm, number> = { rail: 100, road: 80 }

export type Result = {
  /** 2 fits, 1 is nearly there, 0 is out. */
  state: Uint8Array
  /** How strongly a nearly matching home glows, 0 to 1. */
  glow: Float32Array
  /** How far off a home is in all, 0 when it fits. Orders the homes that are out as well. */
  gap: Float32Array
  fails: Int32Array
  /** The station each home was judged by, as an index into its own list. */
  via: Int8Array
  /** Minutes to the first two destinations. */
  trips: Float32Array[]
  lit: number
  near: number
  /** Homes that would light up if this one condition were dropped. */
  blocked: Partial<Record<Facet, number>>
}
const distances = new Map<string, Float32Array>()
/** Metres from every home to one municipality, 0 inside. */
function fromArea(name: string) {
  let d = distances.get(name)
  if (d) return d
  const { homes, areas } = world(),
    at = areas.findIndex((a) => a.name === name),
    area = areas[at]
  d = Float32Array.from(homes, (h) =>
    !area || h.area === at ? (area ? 0 : 1e6) : metresTo(area.rings, h.x, h.y),
  )
  distances.set(name, d)
  return d
}
export function areaAt(x: number, y: number) {
  return world().areas.find((a) => insideArea(a, x, y))
}
const reachOf = (d: Dest): Reach => reach(d)
/** Straight-line walk, for a home that is close enough to need no train. */
const footMinutes = (h: CityHome, d: { x: number; y: number }) =>
  Math.ceil((Math.hypot(h.x - d.x, h.y - d.y) * 3.88 * 1.3) / 80)

export function evaluate(w: Want): Result {
  const { homes, lines, stops } = world(),
    n = homes.length
  const room = w.slack === 2 ? 1.8 : 1
  const lineIds = new Set(w.lines.map((l) => lines.indexOf(l)))
  const stopIds = new Set(stops.filter((s) => w.stops.includes(s.ja)).map((s) => s.id))
  const onLine = stops.map((s) => !lineIds.size || s.lines.some((l) => lineIds.has(l)))
  const dests = w.dests.map((d) => {
    const [x, y] = toXY(d.lat, d.lng)
    return { ...d, x, y, reach: reachOf(d) }
  })
  const areaFar = w.areas.map(fromArea)
  const viewMask = w.views.reduce((a, v) => a | (1 << views.indexOf(v)), 0)
  const buildIds = w.builds.map((b) => builds.indexOf(b)),
    faceIds = w.faces.map((f) => faces.indexOf(f)),
    layoutIds = w.layouts.map((l) => layouts.indexOf(l)),
    extraBits = w.extras.map((e) => 1 << extras.indexOf(e))
  const must = w.must.reduce((a, f) => a | bit(f), 0)
  const byStation = lineIds.size || stopIds.size || dests.length || w.walk !== undefined
  const state = new Uint8Array(n),
    glow = new Float32Array(n),
    gap = new Float32Array(n),
    fails = new Int32Array(n),
    via = new Int8Array(n)
  const trips = dests.map(() => new Float32Array(n))
  const single = new Map<number, number>()
  let lit = 0,
    near = 0
  const now = 2026
  for (let i = 0; i < n; i++) {
    const h = homes[i]!
    let sum = 0,
      bad = 0,
      misses = 0
    const add = (f: number, p: number) => {
      if (p > 0) {
        sum += p
        bad |= f
        misses++
      }
    }
    if (w.areas.length) {
      let d = Infinity
      for (const far of areaFar) d = Math.min(d, far[i]!)
      add(AREA, over(d, 0, 700 * room))
    }
    if (w.budget !== undefined && h.monthly > w.budget)
      add(BUDGET, over(h.monthly, w.budget, w.budget * 0.3 * room))
    else if (w.least !== undefined && h.monthly < w.least)
      add(BUDGET, over(w.least - h.monthly, 0, w.least * 0.2 * room))
    if (layoutIds.length) add(LAYOUT, Math.min(...layoutIds.map((l) => roomGap[l]![h.layout]!)) / room)
    if (w.sqm !== undefined) add(SQM, over(w.sqm - h.sqm, 0, w.sqm * 0.22 * room))
    if (buildIds.length) add(BUILD, Math.min(...buildIds.map((b) => buildGap(b, h.build))) / room)
    if (w.age !== undefined) add(AGE, over(now - h.built, w.age, Math.max(4, w.age * 0.6) * room))
    if (w.floor !== undefined) add(FLOOR, over(w.floor - h.floor, 0, Math.max(1, w.floor * 0.4) * room))
    if (faceIds.length) {
      const gap = Math.min(...faceIds.map((f) => Math.min((f - h.face + 8) % 8, (h.face - f + 8) % 8)))
      add(FACE, [0, 0.35, 0.75, OUT, OUT][gap]! / (gap ? room : 1))
    }
    // Any one of the chosen views will do. A home beside the water that looks the other way is nearly there.
    if (viewMask && !(h.views & viewMask)) {
      let p = 1
      if (viewMask & 1) p = Math.min(p, over(h.far[0], 0, 1500))
      if (viewMask & 2) p = Math.min(p, over(h.far[1], 0, 500))
      if (viewMask & 4) p = Math.min(p, over(h.far[2], 0, 350))
      add(VIEW, p >= 1 ? OUT : Math.max(0.4, p) / room)
    }
    if (w.near.length) {
      let p = 0
      for (const k of w.near) {
        const at = farIndex[k]
        if (at !== undefined) p += over(h.far[at]!, nearLimit[k]!, nearLimit[k]! * room)
        else if (!(h.extras & (k === 'store' ? STORE : MARKET))) p += 0.6 / room
      }
      add(NEAR, p)
    }
    if (w.calm.length) {
      let p = 0
      for (const k of w.calm) p += over(calmLimit[k] - h.far[k === 'rail' ? 5 : 6]!, 0, 50 * room)
      add(CALM, p)
    }
    if (extraBits.length) {
      let p = 0
      for (const b of extraBits) if (!(h.extras & b)) p += 0.6 / room
      add(EXTRA, p)
    }
    if (byStation) {
      // One station has to do for everything: a stop 3 minutes away is no use if the trip starts at another.
      let best = Infinity
      let keep: [number, number][] = []
      h.stops.forEach(({ stop, walk }, s) => {
        const p: [number, number][] = []
        if (lineIds.size) p.push([LINE, onLine[stop] ? 0 : OUT])
        if (stopIds.size) p.push([STOP, stopIds.has(stop) ? 0 : OUT])
        if (w.walk !== undefined) p.push([WALK, over(walk, w.walk, Math.max(4, w.walk * 0.8) * room)])
        let trip = 0
        for (const d of dests) {
          const strict = Math.min(Math.round(walk + d.reach.minutes[d.changes]![stop]!), footMinutes(h, d))
          let q = over(strict, d.max, Math.max(8, d.max * 0.35) * room)
          // One more change than asked for, but in time, is a near miss as well.
          if (q && d.changes < 3) {
            const extra = Math.round(walk + d.reach.minutes[d.changes + 1]![stop]!)
            if (extra <= d.max) q = Math.min(q, 0.55 / room)
          }
          trip += q
        }
        if (dests.length) p.push([TRIP, trip])
        const total = p.reduce((a, [, v]) => a + v, 0) + walk * 1e-4
        if (total < best) {
          best = total
          keep = p
          via[i] = s
        }
      })
      for (const [f, p] of keep) add(f, p)
      const home = h.stops[via[i]!]!
      dests.forEach((d, k) => {
        const strict = Math.round(home.walk + d.reach.minutes[d.changes]![home.stop]!)
        const loose = Math.round(home.walk + d.reach.minutes[Math.min(3, d.changes + 1)]![home.stop]!)
        trips[k]![i] = Math.min(footMinutes(h, d), strict <= d.max * 1.35 || strict < 1e3 ? strict : loose)
      })
    }
    fails[i] = bad
    gap[i] = sum + Math.max(0, misses - 1) * 0.4 + (bad & must ? 20 : 0)
    if (!bad) {
      state[i] = 2
      glow[i] = 1
      lit++
    } else {
      if (misses === 1) single.set(bad, (single.get(bad) ?? 0) + 1)
      if (w.slack && !(bad & must) && misses <= 2 && sum <= 1.0001) {
        state[i] = 1
        glow[i] = 1 - sum
        near++
      }
    }
  }
  const blocked: Result['blocked'] = {}
  for (const f of facets) if (isSet(w, f)) blocked[f] = single.get(bit(f)) ?? 0
  return { state, glow, gap, fails, via, trips, lit, near, blocked }
}
const [
  AREA,
  LINE,
  STOP,
  TRIP,
  WALK,
  BUDGET,
  LAYOUT,
  SQM,
  BUILD,
  AGE,
  FLOOR,
  FACE,
  VIEW,
  NEAR,
  CALM,
  EXTRA,
] = facets.map(bit) as [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]
const STORE = 1 << extras.indexOf('store'),
  MARKET = 1 << extras.indexOf('market')

/** One change that would light more homes, and how many. */
export type Hint = { facet: Facet; gain: number; next: Want; value?: number | string }
export function hints(w: Want, r: Result): Hint[] {
  const { homes, areas } = world()
  const out: Hint[] = []
  const alone = (f: Facet) => {
    const b = bit(f),
      list: number[] = []
    r.fails.forEach((x, i) => x === b && list.push(i))
    return list
  }
  /** The smallest step that brings a fair share of what is waiting just past the limit. */
  const step = (f: Facet, need: (i: number) => number, size: number, limit: number, up: boolean) => {
    const list = alone(f).map(need)
    if (!list.length) return
    const reachable = (v: number) => list.filter((n) => (up ? n <= v : n >= v)).length
    const top = reachable(up ? limit + size * 6 : limit - size * 6)
    for (let k = 1; k <= 6; k++) {
      const v = up ? limit + size * k : limit - size * k,
        gain = reachable(v)
      if (v > 0 && gain >= Math.max(3, top * 0.3)) return { value: v, gain }
    }
    return
  }
  const push = (
    facet: Facet,
    got: { value: number; gain: number } | undefined,
    next: (v: number) => Want,
  ) => {
    if (got) out.push({ facet, gain: got.gain, value: got.value, next: next(got.value) })
  }
  if (w.budget !== undefined)
    push(
      'budget',
      step('budget', (i) => homes[i]!.monthly, 5000, w.budget, true),
      (budget) => ({ ...w, budget }),
    )
  if (w.walk !== undefined)
    push(
      'walk',
      step('walk', (i) => homes[i]!.stops[r.via[i]!]!.walk, 1, w.walk, true),
      (walk) => ({
        ...w,
        walk,
      }),
    )
  if (w.age !== undefined)
    push(
      'age',
      step('age', (i) => 2026 - homes[i]!.built, 5, w.age, true),
      (age) => ({ ...w, age }),
    )
  if (w.sqm !== undefined)
    push(
      'sqm',
      step('sqm', (i) => homes[i]!.sqm, 2, w.sqm, false),
      (sqm) => ({ ...w, sqm }),
    )
  if (w.floor !== undefined && w.floor > 1)
    push(
      'floor',
      step('floor', (i) => homes[i]!.floor, 1, w.floor, false),
      (floor) => ({
        ...w,
        floor: floor > 1 ? floor : undefined,
      }),
    )
  if (w.dests.length) {
    const longer = (more: number) => ({
      ...w,
      dests: w.dests.map((d) => ({ ...d, max: Math.min(90, d.max + more) })),
    })
    for (const more of [5, 10]) {
      const gain = evaluate(longer(more)).lit - r.lit
      if (gain > 2 && (more === 10 || gain >= Math.max(3, r.lit * 0.1))) {
        out.push({ facet: 'trip', gain, value: more, next: longer(more) })
        break
      }
    }
    if (w.dests.some((d) => d.changes < 2)) {
      const next = {
        ...w,
        dests: w.dests.map((d) => ({ ...d, changes: Math.min(3, d.changes + 1) as Changes })),
      }
      const gain = evaluate(next).lit - r.lit
      if (gain > 2) out.push({ facet: 'trip', gain, value: 'change', next })
    }
  }
  const choice = <T extends string>(
    f: Facet,
    chosen: T[],
    all: readonly T[],
    has: (h: CityHome, o: number) => boolean,
    set: (v: T[]) => Partial<Want>,
  ) => {
    if (!chosen.length) return
    const list = alone(f)
    let best = -1,
      gain = 2
    all.forEach((o, n) => {
      if (chosen.includes(o)) return
      const c = list.filter((i) => has(homes[i]!, n)).length
      if (c > gain) {
        gain = c
        best = n
      }
    })
    if (best >= 0)
      out.push({ facet: f, gain, value: all[best], next: { ...w, ...set([...chosen, all[best]!]) } })
  }
  choice(
    'build',
    w.builds,
    builds,
    (h, o) => h.build === o,
    (v) => ({ builds: v }),
  )
  choice(
    'face',
    w.faces,
    faces,
    (h, o) => h.face === o,
    (v) => ({ faces: v }),
  )
  choice(
    'layout',
    w.layouts,
    layouts,
    (h, o) => h.layout === o,
    (v) => ({ layouts: v }),
  )
  choice(
    'view',
    w.views,
    views,
    (h, o) => !!(h.views & (1 << o)),
    (v) => ({ views: v }),
  )
  choice(
    'area',
    w.areas,
    areas.map((a) => a.name),
    (h, o) => h.area === o,
    (v) => ({ areas: v }),
  )
  for (const f of ['near', 'calm', 'extra'] as const) {
    const gain = r.blocked[f] ?? 0
    if (gain > 2) out.push({ facet: f, gain, next: without(w, f) })
  }
  return out.filter((h) => !w.must.includes(h.facet)).sort((a, b) => b.gain - a.gain)
}

export type Order = 'best' | 'cheap' | 'fast' | 'large' | 'new'
const sizeRent = (h: CityHome) => h.monthly / (12000 + h.sqm * 2300)
let middles: number[] | undefined
/** What a home of this size usually costs in each district, as a share of the city's. */
function middle(area: number) {
  if (!middles) {
    const all: number[][] = world().areas.map(() => [])
    for (const h of world().homes) all[h.area]!.push(sizeRent(h))
    middles = all.map((x) => x.sort((a, b) => a - b)[x.length >> 1] ?? 1)
  }
  return middles[area]!
}
/** How many per cent cheaper than homes of its size in the same district. Below zero is dearer. */
export const bargain = (h: CityHome) => Math.round((1 - sizeRent(h) / middle(h.area)) * 100)
/** Full matches first, then the closest misses. With `only`, just the homes of that state. */
export function ranked(w: Want, r: Result, order: Order = 'best', only?: 0 | 1 | 2): number[] {
  const { homes } = world()
  const trip = (i: number) => r.trips.reduce((a, t) => a + t[i]!, 0)
  const limit = w.dests.reduce((a, d) => a + d.max, 0) || 1
  const score = (i: number) => {
    const h = homes[i]!
    if (order === 'cheap') return h.monthly
    if (order === 'large') return -h.sqm
    if (order === 'new') return -h.built * 1000 - h.id / 1e4
    if (order === 'fast') return (w.dests.length ? trip(i) : 0) * 100 + h.stops[r.via[i]!]!.walk
    // Rent for the space, time on the way, the walk and the age, each about as heavy as people treat them.
    return (
      sizeRent(h) * 0.35 +
      (sizeRent(h) / middle(h.area)) * 0.3 +
      (w.dests.length ? (trip(i) / limit) * 0.35 : 0) +
      h.stops[r.via[i]!]!.walk * 0.012 +
      (2026 - h.built) * 0.006 -
      (h.views ? 0.06 : 0)
    )
  }
  const list: [number, number][] = []
  r.state.forEach((s, i) => {
    if (only === undefined ? s : s === only)
      list.push([i, (2 - s) * 1e9 + (s < 2 && order === 'best' ? r.gap[i]! * 2 : 0) + score(i)])
  })
  return list.sort((a, b) => a[1] - b[1]).map(([i]) => i)
}
/** The home to look at first: the best value that fits, or the one that comes closest when none does. */
export function bestOf(w: Want, r: Result): number | undefined {
  return ranked(w, r, 'best', r.lit ? 2 : r.near ? 1 : 0)[0]
}
/** What each option of a group would light, with every other condition kept. */
export function tally(
  w: Want,
  f: Facet,
  test: (h: CityHome, i: number) => number | undefined,
  size: number,
) {
  const r = evaluate(without(w, f)),
    { homes } = world(),
    out = new Array<number>(size).fill(0)
  r.state.forEach((s, i) => {
    if (s !== 2) return
    const k = test(homes[i]!, i)
    if (k !== undefined && k >= 0 && k < size) out[k]!++
  })
  return out
}
export function tallyBits(w: Want, f: Facet, bits: (h: CityHome) => number, size: number) {
  const r = evaluate(without(w, f)),
    { homes } = world(),
    out = new Array<number>(size).fill(0)
  r.state.forEach((s, i) => {
    if (s !== 2) return
    const b = bits(homes[i]!)
    for (let k = 0; k < size; k++) if (b & (1 << k)) out[k]!++
  })
  return out
}

const keys = Object.keys(nothing) as (keyof Want)[]
/** Only what was chosen goes into the link. */
export function toHash(w: Want) {
  const small = Object.fromEntries(
    keys
      .filter((k) => k !== 'slack' || w.slack !== 1)
      .concat(['walk', 'budget', 'least', 'sqm', 'age', 'floor'])
      .map((k) => [k, w[k]] as const)
      .filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)),
  )
  return Object.keys(small).length ? '#' + encodeURIComponent(JSON.stringify(small)) : ''
}
export function fromHash(hash: string): Want {
  try {
    const v = JSON.parse(decodeURIComponent(hash.slice(1))) as Record<string, unknown>
    const names = <T extends string>(x: unknown, all: readonly T[]) =>
      Array.isArray(x) ? all.filter((o) => x.includes(o)) : []
    const number = (x: unknown, lo: number, hi: number) =>
      typeof x === 'number' && x >= lo && x <= hi ? x : undefined
    const { areas, lines, stops } = world()
    return {
      areas: names(
        v.areas,
        areas.map((a) => a.name),
      ),
      lines: names(v.lines, lines),
      stops: names(v.stops, [...new Set(stops.map((s) => s.ja))]),
      dests: (Array.isArray(v.dests) ? (v.dests as Record<string, unknown>[]) : [])
        .slice(0, 3)
        .flatMap((d): Dest[] => {
          const lat = number(d?.lat, 35, 36.2),
            lng = number(d?.lng, 138.8, 140.6),
            max = number(d?.max, 5, 90),
            changes = number(d?.changes, 0, 3)
          return typeof d?.name === 'string' && lat && lng && max && changes !== undefined
            ? [{ name: d.name.slice(0, 40), lat, lng, max, changes: Math.round(changes) as Changes }]
            : []
        }),
      walk: number(v.walk, 1, 22),
      budget: number(v.budget, 20000, 1000000),
      least: number(v.least, 20000, 1000000),
      layouts: names(v.layouts, layouts),
      sqm: number(v.sqm, 10, 100),
      builds: names(v.builds, builds),
      age: number(v.age, 1, 60),
      floor: number(v.floor, 2, 40),
      faces: names(v.faces, faces),
      views: names(v.views, views),
      near: names(v.near, nears),
      calm: names(v.calm, calms),
      extras: names(v.extras, extras),
      must: names(v.must, facets),
      slack: (number(v.slack, 0, 2) ?? 1) as Slack,
    }
  } catch {
    return nothing
  }
}
