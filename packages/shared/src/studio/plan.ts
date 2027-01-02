import { finishes, fixtureColors } from './finishes.js'
import type { Lang, Property } from '../domain.js'
import { pick } from '../finderText.js'
import { cityNumber } from '../listingId.js'
import { cityFacts } from '../cityStock.js'
import { facingAngle } from '../sun.js'

/** x is right and z is down in the plan. y is height above the finished floor. All geometry is in metres. */
export type RoomInput = Pick<Property, 'layout'> &
  Partial<
    Pick<
      Property,
      | 'id'
      | 'title'
      | 'art'
      | 'sizeSqm'
      | 'lat'
      | 'lng'
      | 'floor'
      | 'orientation'
      | 'builtYear'
      | 'tags'
      | 'roomEvidence'
    >
  >
export type Point = { x: number; z: number }
export type Bounds = Point & { w: number; d: number }
export type SpaceKind =
  'living' | 'bed' | 'main' | 'bath' | 'wc' | 'entry' | 'kitchen' | 'dining' | 'closet'
export type Space = Bounds & { id: number; kind: SpaceKind; count: number }
export type Opening = {
  kind: 'entry' | 'door' | 'passage' | 'window'
  at: number
  span: number
  sill: number
  top: number
}
export type Wall = {
  id: number
  axis: 'x' | 'z'
  fixed: number
  lo: number
  hi: number
  a: number
  b?: number
  inside: 1 | -1
  opening?: Opening
}
export type Power = Point & {
  id: number
  wall: number
  room: number
  y: number
  facing: number
  source: 'estimate' | 'plan' | 'photo'
}
export type Fixture = Bounds & {
  kind: 'counter' | 'tub' | 'wc' | 'column' | 'shoes'
  h: number
  facing: number
}
export type Cut = { axis: 'x' | 'z'; at: number; from: number; to: number }
export type Finish = {
  wall: string
  floor: string
  bright?: number
  width?: number
  edges?: number
  plate?: number
  zone?: 'bed' | 'living' | 'main'
  paper?: 'cross' | 'stone' | 'linen' | 'smooth' | 'stripe'
  grain?: 'plank' | 'parquet' | 'stone'
  plateSide?: 'left' | 'right'
  bedSide?: 'left' | 'right'
  heating?: 'base' | 'panel'
  screen?: boolean
  bare?: boolean
  sill?: number
  panes?: number
  trim?: string
  sheer?: boolean
  sideWindow?: boolean
  desk?: 'oak' | 'ivory' | 'dark'
  trees?: boolean
}
export type Evidence = {
  plan?: { aspect: number; cuts: Cut[]; marks: Point[] }
  room?: Finish
  bed?: Finish
  living?: Finish
  kitchen?: Finish
  bath?: Finish
  balcony?: { rail: 'bars' | 'panel' | 'glass'; floor: string; trim: string }
}
export type Apartment = {
  seed: number
  width: number
  depth: number
  height: number
  area: number
  direction?: number
  lat: number
  lng: number
  rooms: Space[]
  walls: Wall[]
  outlets: Power[]
  fixtures: Fixture[]
  mirrored: boolean
  level: number
  reference: number
  source: 'sample' | 'estimate' | 'plan'
  balcony: number
  rail: 'bars' | 'glass' | 'panel'
  evidence?: Evidence
}
export const limit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const metres = (n: number) => (Math.round(n * 100) / 100).toFixed(2) + ' m'
export const atCentre = (r: Bounds) => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 })
export const inRect = (r: Bounds, p: Point, gap = 0) =>
  p.x >= r.x + gap && p.x <= r.x + r.w - gap && p.z >= r.z + gap && p.z <= r.z + r.d - gap
export const occupiable = (r: Space) => ['main', 'living', 'bed', 'dining'].includes(r.kind)
export function roomLabel(r: Space, lang: Lang) {
  const l = pick(lang)
  return {
    living: l('客厅', 'リビング', 'Living'),
    bed: l('卧室', '洋室', 'Bedroom') + (r.count > 1 ? ' ' + r.count : ''),
    main: l('居室', '洋室', 'Studio'),
    bath: l('浴室', '浴室', 'Bath'),
    wc: l('卫生间', 'トイレ', 'WC'),
    entry: l('玄关', '玄関', 'Entry'),
    kitchen: l('厨房', 'キッチン', 'Kitchen'),
    dining: l('餐厨', 'DK', 'Dining'),
    closet: l('收纳', '収納', 'Closet'),
  }[r.kind]
}
export function planSeed(p: RoomInput) {
  // The oldest demo data has different public and database UUIDs. Use its stable fixture identity.
  const text = [
    p.art || p.id,
    cityNumber(p.id ?? '') ?? p.title,
    p.layout,
    p.sizeSqm,
    p.orientation,
    p.floor,
  ].join('|')
  let seed = 0x811c9dc5
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619)
  return seed >>> 0
}
export function noise(seed: number) {
  let n = seed || 7291
  return () => {
    n ^= n << 13
    n ^= n >>> 17
    n ^= n << 5
    return (n >>> 0) / 4294967296
  }
}
export const wallPoint = (w: Wall, t: number, inset = 0): Point =>
  w.axis === 'x' ? { x: t, z: w.fixed + inset * w.inside } : { x: w.fixed + inset * w.inside, z: t }
export const facingFromWall = (w: Wall) =>
  w.axis === 'x' ? (w.inside === 1 ? 0 : 2) : w.inside === 1 ? 1 : 3
export const solidRuns = (w: Wall): [number, number][] => {
  const o = w.opening
  return o
    ? [
        [w.lo, o.at - o.span / 2],
        [o.at + o.span / 2, w.hi],
      ]
    : [[w.lo, w.hi]]
}
const close = (a: number, b: number) => Math.abs(a - b) < 0.0001
function wallsOf(rooms: Space[], width: number, depth: number) {
  const walls: Wall[] = []
  for (const a of rooms) {
    const line = (
      axis: Wall['axis'],
      fixed: number,
      lo: number,
      hi: number,
      inside: 1 | -1,
      b?: number,
    ) => {
      if (hi - lo > 0.0001) walls.push({ id: walls.length, axis, fixed, lo, hi, inside, a: a.id, b })
    }
    if (close(a.x, 0)) line('z', 0, a.z, a.z + a.d, 1)
    if (close(a.x + a.w, width)) line('z', width, a.z, a.z + a.d, -1)
    if (close(a.z, 0)) line('x', 0, a.x, a.x + a.w, 1)
    if (close(a.z + a.d, depth)) line('x', depth, a.x, a.x + a.w, -1)
    for (const b of rooms) {
      if (close(a.x + a.w, b.x))
        line('z', b.x, Math.max(a.z, b.z), Math.min(a.z + a.d, b.z + b.d), -1, b.id)
      if (close(a.z + a.d, b.z))
        line('x', b.z, Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w), -1, b.id)
    }
  }
  return walls
}

/** Partition a recognised drawing using spanning strokes, outer box already normalised. */
function tracedRooms(
  plan: NonNullable<Evidence['plan']>,
  w: number,
  d: number,
  expected: number,
  ldk: boolean,
) {
  let boxes: Bounds[] = [{ x: 0, z: 0, w, d }]
  for (let pass = 0; pass < 11; pass++) {
    let best = 0,
      replace: Bounds[] | undefined
    for (const r of boxes)
      for (const cut of plan.cuts) {
        const across = cut.axis === 'x'
        const start = across ? r.x : r.z,
          len = across ? r.w : r.d,
          extent = across ? w : d
        const overlap = Math.min(start + len, cut.to * extent) - Math.max(start, cut.from * extent)
        const split = cut.at * (across ? d : w) - (across ? r.z : r.x)
        const rest = (across ? r.d : r.w) - split
        if (overlap < len * 0.72 || Math.min(split, rest) < 0.76 || overlap <= best) continue
        const a = across ? { ...r, d: split } : { ...r, w: split }
        const b = across ? { ...r, z: r.z + split, d: rest } : { ...r, x: r.x + split, w: rest }
        best = overlap
        replace = boxes.filter((v) => v !== r).concat(a, b)
      }
    if (!replace) break
    boxes = replace
  }
  if (boxes.length < 2 || boxes.length < expected) return
  // Favour habitable rooms with daylight. Avoid assigning a large balcony-facing zone to the WC.
  const priority = (r: Bounds) => r.w * r.d * (close(r.z + r.d, d) ? 1.53 : 1)
  boxes.sort((a, b) => priority(b) - priority(a))
  const main = boxes.slice(0, expected)
  const rest = boxes.slice(expected)
  const entry = rest.find((r) => r.z === 0 && r.w >= 0.88) ?? main.find((r) => r.z === 0)
  if (!entry) return
  const other = rest.filter((r) => r !== entry)
  return boxes.map((r, i): Bounds & { kind: SpaceKind } => ({
    ...r,
    kind:
      i < expected
        ? i === 0 && ldk
          ? 'living'
          : expected === 1
            ? 'main'
            : 'bed'
        : r === entry
          ? 'entry'
          : r.w * r.d > 5.5
            ? 'kitchen'
            : other.indexOf(r) === 0
              ? 'bath'
              : other.indexOf(r) === 1
                ? 'wc'
                : 'closet',
  }))
}
export function roomFinish(a: Apartment, id: number) {
  const kind = a.rooms[id]?.kind
  const e = a.evidence
  if (kind === 'kitchen' || kind === 'entry' || kind === 'dining') return e?.kitchen
  if (kind === 'bath' || kind === 'wc') return e?.bath
  return (kind === 'bed' ? e?.bed : kind === 'living' ? e?.living : undefined) ?? e?.room
}
export function apartment(p: RoomInput, source: Evidence | undefined = p.roomEvidence): Apartment {
  const swatch = p.art ? finishes[(p.art - 1) % finishes.length] : undefined
  const evidence: Evidence = {
    ...source,
    room: source?.room ?? source?.living ?? source?.bed ?? swatch,
    kitchen: source?.kitchen ?? (p.art ? fixtureColors[0]![(p.art - 1) % 9] : undefined),
    bath: source?.bath ?? (p.art ? fixtureColors[1]![(p.art - 1) % 9] : undefined),
  }

  const seed = planSeed(p),
    random = noise(seed)
  const area = limit(Number(p.sizeSqm) || 22, 10, 500)
  const ldk = p.layout.includes('LDK'),
    dk = !ldk && p.layout.includes('DK')
  const count = limit(Number(p.layout[0]) || 1, 1, 4)
  const n = count + (ldk ? 1 : 0)
  const ratio = n === 1 ? (dk ? 0.54 : 0.435) : n === 2 ? 0.84 : n === 3 ? 0.94 : 1.09
  const tuned = ratio * (0.92 + random() * 0.18)
  let width = Math.sqrt(area * tuned)
  const hints = evidence?.plan
  const traced =
    hints && tracedRooms(hints, Math.sqrt(area * hints.aspect), Math.sqrt(area / hints.aspect), n, ldk)
  if (traced && hints) width = Math.sqrt(area * hints.aspect)
  const depth = area / width
  const mirrored = !traced && random() < 0.5
  const height =
    Math.round((2.34 + random() * 0.18 + ((p.builtYear ?? 2000) > 2010 ? 0.04 : 0)) * 100) / 100
  const rooms: Space[] = []
  const add = (kind: SpaceKind, x: number, z: number, w: number, d: number) => {
    const counter = rooms.filter((r) => r.kind === kind).length + 1
    rooms.push({ id: rooms.length, kind, x: mirrored ? width - x - w : x, z, w, d, count: counter })
  }
  if (traced) {
    for (const r of traced) add(r.kind, r.x, r.z, r.w, r.d)
  } else {
    const service = Math.min(
      depth * 0.48,
      dk
        ? depth * (0.426 + random() * 0.047)
        : n === 1
          ? limit(depth * (0.36 + random() * 0.058), 2.23, 2.85)
          : limit(depth * (0.276 + random() * 0.045), 2.32, 2.86),
    )
    const wet = Math.min(1.4 + random() * 0.27, width * 0.47)
    const split = service * (0.546 + random() * 0.064)
    const open = depth - service
    const single: SpaceKind = ldk ? 'living' : n > 1 ? 'bed' : 'main'
    const left = n === 1 ? width : width * ((ldk ? 0.56 : 0.5) + (random() - 0.5) * 0.061)
    // The entrance is on the opposite side of the home from the main glazing.
    if (n === 1) add(single, 0, service, width, open)
    else {
      const back = open * (0.452 + random() * 0.065)
      if (n >= 4) {
        add(single, 0, service + back, left, open - back)
        add('bed', 0, service, left, back)
      } else add(single, 0, service, left, open)
      if (n >= 3) {
        add('bed', left, service + back, width - left, open - back)
        add('bed', left, service, width - left, n === 5 ? back / 2 : back)
        if (n === 5) add('bed', left, service + back / 2, width - left, back / 2)
      } else add('bed', left, service, width - left, open)
    }
    const separate = p.tags?.includes('separateBath') || area >= 19
    add('bath', width - wet, 0, wet, separate ? split : service)
    if (separate) add('wc', width - wet, split, wet, service - split)
    add(dk ? 'dining' : p.layout === '1R' ? 'entry' : 'kitchen', 0, 0, width - wet, service)
  }
  const walls = wallsOf(rooms, width, depth)
  const entrance =
    rooms.find((r) => r.z === 0 && ['entry', 'kitchen', 'dining'].includes(r.kind)) ??
    rooms.find((r) => r.z === 0)!
  const entry = walls.find((w) => w.a === entrance.id && w.axis === 'x' && w.fixed === 0)!
  const entrySpan = Math.min(0.84, entry.hi - entry.lo - 0.18)
  entry.opening = {
    kind: 'entry',
    at: (entry.lo + entry.hi) / 2 + (traced ? 0 : (mirrored ? -1 : 1) * Math.max(0, entrance.w / 2 - 0.59)),
    span: entrySpan,
    sill: 0,
    top: 2.05,
  }
  // Span a tree of real doorways. Prefer the hall, keep bath and WC out of circulation routes.
  const reached = new Set([entrance.id])
  while (reached.size < rooms.length) {
    let chosen: Wall | undefined,
      score = -Infinity
    for (const w of walls) {
      if (w.b === undefined || reached.has(w.a) === reached.has(w.b)) continue
      const a = rooms[w.a]!,
        b = rooms[w.b]!
      const len = w.hi - w.lo
      const min = len < 0.83 ? -100 : 0
      const s =
        min +
        len +
        (a === entrance || b === entrance ? 8 : 0) +
        ([a, b].some((r) => r.kind === 'living') ? 2 : 0) -
        ([a, b].some((r) => ['bath', 'wc', 'closet'].includes(r.kind)) && a !== entrance && b !== entrance
          ? 20
          : 0)
      if (s > score) {
        chosen = w
        score = s
      }
    }
    if (!chosen) break
    const w = chosen,
      a = rooms[w.a]!,
      b = rooms[w.b!]!
    const passage =
      (a === entrance || b === entrance) &&
      (a.kind === 'living' || b.kind === 'living' || p.layout === '1R')
    const len = w.hi - w.lo
    const span = passage ? Math.min(2.5, len - 0.18) : Math.min(0.81, len - 0.16)
    const offset = passage ? 0.5 : len > 1.9 ? (mirrored ? 0.32 : 0.68) : 0.5
    w.opening = {
      kind: passage ? 'passage' : 'door',
      at: w.lo + span / 2 + (len - span) * offset,
      span,
      sill: 0,
      top: passage ? height : 2.03,
    }
    reached.add(w.a)
    reached.add(w.b!)
  }
  const level = limit(p.floor ?? 2, 0, 68)
  const reference = rooms.find((r) => r.kind === evidence.room?.zone)?.id ?? 0
  const extra = cityFacts(p.id ?? '')?.extras
  const hasBalcony = !!evidence.balcony || (extra != null ? !!(extra & 2) : !!p.art && seed % 4 !== 0)
  const balcony = hasBalcony
    ? Math.round((0.86 + (seed % 34) / 100 + (area >= 38 ? 0.14 : 0)) * 100) / 100
    : 0
  const rail =
    evidence.balcony?.rail ??
    (p.art && p.art % 13 === 6 ? 'panel' : (['bars', 'panel', 'glass'] as const)[seed % 3]!)
  const egress =
    rooms.find((r) => occupiable(r) && close(r.z + r.d, depth) && r.kind === 'living') ??
    rooms.find((r) => occupiable(r) && close(r.z + r.d, depth) && r.id !== reference) ??
    rooms.find((r) => occupiable(r) && close(r.z + r.d, depth))
  const fixtures: Fixture[] = []
  const outlets: Power[] = []
  for (const r of rooms) {
    const sides = walls.filter((w) => w.a === r.id && w.b === undefined)
    const front = sides.find((w) => w.axis === 'x' && w.fixed === depth)
    const side = sides.find((w) => w.axis === 'z')
    if (occupiable(r) && r.kind !== 'dining') {
      const windows = front ? [front] : side ? [side] : sides.filter((w) => !w.opening).slice(0, 1)
      const finish =
        (r.kind === 'bed' ? evidence.bed : r.kind === 'living' ? evidence.living : undefined) ??
        (reference === r.id ? evidence.room : undefined)
      if (front && side && (finish?.sideWindow || (!finish?.panes && (seed + r.id) % 5 === 0)) && r.d > 2.3)
        windows.push(side)
      for (const w of windows) {
        const main = w === front,
          len = w.hi - w.lo
        const walkout = !!balcony && egress === r && main
        const frac = main && finish?.width ? finish.width : (main ? 0.6 : 0.42) + 0.08 * random()
        const span = Math.min(len - 0.38, limit(len * frac, 0.85, main ? 2.65 : 1.65))
        const offset =
          main && finish?.bright != null ? limit(finish.bright, 0.15, 0.85) : 0.25 + random() * 0.5
        const at = w.lo + span / 2 + 0.14 + (len - span - 0.28) * offset
        w.opening = {
          kind: 'window',
          at,
          span,
          sill: walkout ? 0.08 : (finish?.sill ?? (main ? 0.65 : 0.83)),
          top: Math.min(height - 0.19, 1.98 + random() * 0.16),
        }
      }
      if (r.id === 0 && r.w > 2.7 && seed % 3 !== 1 && front) {
        const left = front.opening!.at - r.x >= r.w / 2
        const s = 0.21 + random() * 0.1
        fixtures.push({
          kind: 'column',
          x: left ? r.x : r.x + r.w - s,
          z: r.z + r.d - s,
          w: s,
          d: s,
          h: height,
          facing: 0,
        })
      }
    }
    if (r.kind === 'bath' || r.kind === 'wc') {
      const tub = r.kind === 'bath',
        s = Math.min(r.w - 0.2, tub ? 0.69 : 0.41)
      fixtures.push({
        kind: tub ? 'tub' : 'wc',
        x: r.x + (r.w - s) * (traced ? 0.5 : mirrored ? 0.14 : 0.86),
        z: r.z + 0.105,
        w: s,
        d: Math.min(tub ? 1.32 : 0.68, r.d - 0.2),
        facing: 0,
        h: tub ? 0.52 : 0.42,
      })
    }
  }
  if (!traced) {
    const d = Math.min(entrance.d - 0.24, area < 23 ? 1.38 : 2.0)
    const w = Math.min(0.59, entrance.w - 0.97)
    if (w > 0.3)
      fixtures.push({
        kind: 'counter',
        x: mirrored ? width - w - 0.065 : 0.065,
        z: 0.125,
        w,
        d,
        h: 0.86,
        facing: mirrored ? 3 : 1,
      })
  }
  for (const r of rooms) {
    if (!occupiable(r) && r !== entrance) continue
    const surfaces = walls.filter((w) => w.a === r.id || w.b === r.id)
    const candidates = surfaces
      .flatMap((w) => solidRuns(w).map(([a, b]) => ({ a, b, w })))
      .filter((v) => v.b - v.a > 0.52)
      .sort((a, b) => b.b - b.a - (a.b - a.a))
    const used = new Set<number>()
    for (const { w, a, b } of candidates) {
      if (used.size >= (r === entrance ? 1 : r.w * r.d > 14 ? 3 : 2) || used.has(w.id)) continue
      const at = a + 0.25 + (b - a - 0.5) * (0.18 + random() * 0.64)
      const inward = w.a === r.id ? 1 : -1
      const pos = wallPoint(w, at, inward * 0.067)
      if (fixtures.some((f) => inRect(f, pos, -0.06))) continue
      outlets.push({
        ...pos,
        id: outlets.length,
        wall: w.id,
        room: r.id,
        y: r === entrance ? 1.1 : 0.26,
        facing: (facingFromWall(w) + (inward === 1 ? 0 : 2)) % 4,
        source: 'estimate',
      })
      used.add(w.id)
    }
  }
  if (traced && hints)
    for (const mark of hints.marks) {
      const p = { x: mark.x * width, z: mark.z * depth }
      const r = rooms.find((r) => inRect(r, p))
      if (!r) continue
      const near = walls
        .filter((w) => w.a === r.id || w.b === r.id)
        .map((w) => {
          const along = w.axis === 'x' ? p.x : p.z
          return { w, along, gap: Math.abs(w.fixed - (w.axis === 'x' ? p.z : p.x)) }
        })
        .find(
          ({ w, along, gap }) =>
            gap < 0.28 &&
            ((w.opening?.kind === 'window' &&
              w.opening.sill > 0.4 &&
              along > w.lo + 0.09 &&
              along < w.hi - 0.09) ||
              solidRuns(w).some(([a, b]) => along > a + 0.09 && along < b - 0.09)),
        )
      if (!near) continue
      const { w, along } = near,
        side = w.a === r.id ? 1 : -1
      outlets.push({
        ...wallPoint(w, along, side * 0.067),
        id: outlets.length,
        wall: w.id,
        room: r.id,
        y: 0.26,
        facing: (facingFromWall(w) + (side === 1 ? 0 : 2)) % 4,
        source: 'plan',
      })
    }
  const plate = evidence?.room?.plate
  if (plate != null) {
    const r = rooms[reference]!,
      side = evidence.room?.plateSide
    // A photo faces the main window. Its left-hand return is the high-x side of the plan.
    const t = side ? r.z + r.d * (1 - plate) : r.x + r.w * (1 - plate)
    const w = walls.find(
      (w) =>
        (w.a === reference || w.b === reference) &&
        t > w.lo &&
        t < w.hi &&
        (side
          ? w.axis === 'z' && close(w.fixed, side === 'left' ? r.x + r.w : r.x)
          : w.axis === 'x' && close(w.fixed, r.z + r.d)),
    )
    if (
      w &&
      ((w.opening?.kind === 'window' && w.opening.sill > 0.4 && t > w.lo + 0.12 && t < w.hi - 0.12) ||
        solidRuns(w).some(([a, b]) => t > a + 0.12 && t < b - 0.12)) &&
      !fixtures.some((f) => inRect(f, wallPoint(w, t), -0.1))
    ) {
      const known = outlets.find((o) => o.wall === w.id && o.room === reference)
      const sign = w.a === reference ? 1 : -1
      const candidate: Power = {
        ...wallPoint(w, t, sign * 0.067),
        id: known?.id ?? outlets.length,
        wall: w.id,
        room: reference,
        y: 0.23,
        facing: (facingFromWall(w) + (sign < 0 ? 2 : 0)) % 4,
        source: 'photo',
      }
      if (!outlets.some((o) => o.wall === w.id && o.room === reference && o.source === 'plan')) {
        if (known) outlets[known.id] = candidate
        else outlets.push(candidate)
      }
    }
  }
  return {
    seed,
    width,
    depth,
    height,
    area,
    mirrored,
    rooms,
    walls,
    fixtures,
    outlets,
    lat: p.lat ?? 35.68,
    lng: p.lng ?? 139.7,
    direction: facingAngle(p.orientation),
    source: traced ? 'plan' : p.art ? 'sample' : 'estimate',
    reference,
    level,
    balcony,
    rail,
    evidence,
  }
}
