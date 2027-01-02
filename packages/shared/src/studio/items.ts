import type { Lang } from '../domain.js'
import { pick } from '../finderText.js'
import { floorOf, spanOf, type Placed } from '../floor.js'
import {
  atCentre,
  facingFromWall,
  limit,
  occupiable,
  solidRuns,
  wallPoint,
  type Apartment,
  type Bounds,
  type Point,
  type Space,
} from './plan.js'

export const pieces = [
  'bed',
  'desk',
  'chair',
  'sofa',
  'table',
  'cabinet',
  'shelf',
  'fridge',
  'washer',
  'rug',
  'plant',
  'lamp',
  'standing',
  'strip',
  'poster',
  'art',
  'mirror',
  'television',
  'nightstand',
] as const
export type PieceKind = (typeof pieces)[number]
export type Piece = {
  id: number
  kind: PieceKind
  size: number
  x: number
  z: number
  turn: number
  finish: number
  y?: number
  light?: boolean
  kelvin?: number
  power?: number
  outlet?: number
}
export type ItemSize = readonly [width: number, depth: number, height: number]
/** Illustrative footprints and highest points in cm, not product specifications or required clearances. */
export const sizes: Record<PieceKind, readonly ItemSize[]> = {
  bed: [
    [97, 195, 72],
    [120, 195, 78],
    [140, 195, 80],
    [160, 195, 82],
    [80, 180, 62],
  ],
  desk: [
    [100, 60, 72],
    [80, 50, 70],
    [120, 60, 72],
    [140, 70, 72],
  ],
  nightstand: [
    [40, 36, 49],
    [30, 30, 40],
    [52, 40, 55],
  ],
  chair: [
    [46, 47, 82],
    [55, 54, 88],
    [38, 38, 46],
  ],
  sofa: [
    [140, 78, 75],
    [88, 81, 78],
    [176, 84, 80],
    [205, 90, 82],
  ],
  table: [
    [75, 50, 38],
    [60, 45, 35],
    [105, 60, 40],
    [120, 75, 70],
  ],
  shelf: [
    [60, 28, 120],
    [42, 24, 90],
    [90, 30, 180],
  ],
  cabinet: [
    [80, 55, 180],
    [60, 45, 155],
    [120, 58, 200],
  ],
  fridge: [
    [49.7, 59.5, 122],
    [48, 53, 85],
    [55, 64, 158],
    [60, 68, 181],
  ],
  washer: [
    [56, 57, 90],
    [60, 65, 100],
    [64, 72, 106],
  ],
  plant: [
    [32, 32, 80],
    [22, 22, 46],
    [48, 48, 150],
  ],
  lamp: [
    [17, 17, 39],
    [12, 12, 28],
    [22, 22, 54],
  ],
  standing: [
    [32, 32, 147],
    [26, 26, 121],
    [40, 40, 165],
  ],
  strip: [
    [22, 5, 3],
    [28, 5, 3],
    [33, 5, 3],
    [38, 5, 3],
  ],
  rug: [
    [140, 100, 1],
    [90, 55, 1],
    [185, 130, 1],
    [200, 160, 1],
  ],
  poster: [
    [29.7, 1, 42],
    [42, 1, 59.4],
    [51.5, 1, 72.8],
    [59.4, 1, 84.1],
  ],
  art: [
    [40, 4, 50],
    [60, 4, 40],
    [72, 4, 72],
    [90, 4, 60],
  ],
  mirror: [
    [32, 4, 120],
    [50, 4, 160],
    [60, 4, 60],
  ],
  television: [
    [73, 22, 48],
    [96, 25, 61],
    [123, 30, 78],
  ],
}
export const leadMetres = [1, 2, 3, 5]
export const palette = [
  '#c7a17c',
  '#e4dcc9',
  '#36685b',
  '#b95e45',
  '#617d98',
  '#3f4142',
  '#e4b35b',
  '#b79ab6',
]
export const isPrint = (k: PieceKind) => k === 'art' || k === 'poster' || k === 'mirror'
export const isLamp = (k: PieceKind) => k === 'lamp' || k === 'standing'
export const isSupport = (k: PieceKind) =>
  k === 'desk' || k === 'nightstand' || k === 'table' || k === 'shelf'
export function pieceName(k: PieceKind, lang: Lang) {
  const l = pick(lang)
  return {
    bed: l('床', 'ベッド', 'Bed'),
    desk: l('书桌', 'デスク', 'Desk'),
    chair: l('椅子', '椅子', 'Chair'),
    sofa: l('沙发', 'ソファ', 'Sofa'),
    table: l('茶几 / 餐桌', 'テーブル', 'Table'),
    fridge: l('冰箱', '冷蔵庫', 'Fridge'),
    washer: l('洗衣机', '洗濯機', 'Washer'),
    cabinet: l('衣柜', 'ワードローブ', 'Wardrobe'),
    rug: l('地毯', 'ラグ', 'Rug'),
    plant: l('绿植', '観葉植物', 'Plant'),
    shelf: l('书架', '本棚', 'Bookcase'),
    lamp: l('台灯', '卓上ライト', 'Desk lamp'),
    standing: l('落地灯', 'フロアライト', 'Floor lamp'),
    strip: l('插线板', '電源タップ', 'Power strip'),
    poster: l('海报', 'ポスター', 'Poster'),
    art: l('装饰画', 'アート', 'Framed print'),
    mirror: l('镜子', '鏡', 'Mirror'),
    television: l('电视', 'テレビ', 'TV'),
    nightstand: l('床头柜', 'ナイトテーブル', 'Nightstand'),
  }[k]
}
export function sizeLabel(kind: PieceKind, size: number, lang: Lang) {
  const l = pick(lang)
  const tag =
    kind === 'bed'
      ? [
          l('单人', 'シングル', 'Single'),
          l('小双人', 'セミダブル', 'Semi-double'),
          l('双人', 'ダブル', 'Double'),
          l('大双人', 'クイーン', 'Queen'),
          l('短款', 'ショート', 'Short'),
        ][size]
      : kind === 'poster'
        ? ['A3', 'A2', 'B2', 'A1'][size]
        : kind === 'strip'
          ? leadMetres[size] + ' m · ' + (size + 3) + l('插位', '口', ' sockets')
          : ''
  return (tag ? tag + ' · ' : '') + sizes[kind][size]!.join(' × ') + ' cm'
}
export function dimensions(v: Piece) {
  const [w, d, h] = sizes[v.kind][v.size] ?? sizes[v.kind][0]!
  return { w: w / 100, d: d / 100, h: h / 100 }
}
export function footprint(v: Piece): Bounds {
  const size = dimensions(v),
    w = v.turn % 2 ? size.d : size.w,
    d = v.turn % 2 ? size.w : size.d
  return { x: v.x - w / 2, z: v.z - d / 2, w, d }
}
export function restsOn(v: Piece, list: Piece[]) {
  if (v.kind !== 'lamp' && v.kind !== 'television' && v.kind !== 'strip') return
  const b = footprint(v)
  return list.find((q) => q.id !== v.id && isSupport(q.kind) && contains(footprint(q), b, -0.015))
}
export function elevation(v: Piece, list: Piece[]) {
  if (isPrint(v.kind)) return (v.y ?? 1.4) - dimensions(v).h / 2
  const table = restsOn(v, list)
  return table ? dimensions(table).h + 0.003 : v.kind === 'rug' ? 0.004 : 0.016
}
const overlap = (a: Bounds, b: Bounds, g = 0.005) =>
  a.x + a.w > b.x + g && a.x < b.x + b.w - g && a.z + a.d > b.z + g && a.z < b.z + b.d - g
const contains = (a: Bounds, b: Bounds, gap = 0) =>
  b.x >= a.x + gap && b.z >= a.z + gap && b.x + b.w <= a.x + a.w - gap && b.z + b.d <= a.z + a.d - gap
const round = (x: number) => Math.round(x * 100) / 100
export function snap(a: Apartment, p: Piece): Piece {
  const b = footprint(p)
  if (isPrint(p.kind)) {
    const { w, d, h } = dimensions(p)
    let best: Piece | undefined,
      dist = Infinity
    for (const wall of a.walls)
      for (const [from, to] of solidRuns(wall)) {
        if (to - from < w + 0.11) continue
        const at = limit(wall.axis === 'x' ? p.x : p.z, from + w / 2 + 0.055, to - w / 2 - 0.055)
        for (const dir of wall.b === undefined ? [1] : [1, -1]) {
          const pt = wallPoint(wall, at, (0.058 + d / 2) * dir)
          const gap = Math.hypot(pt.x - p.x, pt.z - p.z)
          if (gap >= dist) continue
          best = {
            ...p,
            ...pt,
            y: limit(p.y ?? 1.42, h / 2 + 0.05, a.height - h / 2 - 0.05),
            turn: (facingFromWall(wall) + (dir === 1 ? 0 : 2)) % 4,
          }
          dist = gap
        }
      }
    if (best) return best
  }
  return {
    ...p,
    x: limit(round(p.x), b.w / 2 + 0.06, a.width - b.w / 2 - 0.06),
    z: limit(round(p.z), b.d / 2 + 0.06, a.depth - b.d / 2 - 0.06),
  }
}
export function doorZones(a: Apartment) {
  return a.walls.flatMap((w) => {
    const o = w.opening
    if (o?.kind !== 'entry' && o?.kind !== 'door' && o?.kind !== 'passage') return []
    const p = wallPoint(w, o.at),
      l = Math.min(o.span, 0.78)
    if (o.kind === 'passage') return [{ x: p.x - 0.5, z: p.z - 0.48, w: 1, d: 0.96 }]
    return [
      w.axis === 'x'
        ? { x: p.x - o.span / 2, z: p.z - (w.inside < 0 ? l : 0.3), w: o.span, d: l + 0.3 }
        : { x: p.x - (w.inside < 0 ? l : 0.3), z: p.z - o.span / 2, w: l + 0.3, d: o.span },
    ]
  })
}
export function clash(a: Apartment, list: Piece[], v: Piece) {
  const b = footprint(v),
    y = elevation(v, list),
    h = dimensions(v).h
  if (y + h > a.height + 0.001) return 'high'
  if (!a.rooms.some((r) => contains(r, b, 0.043))) return 'wall'
  if (a.fixtures.some((f) => y < f.h && overlap(f, b))) return 'fixture'
  if (v.kind === 'rug') return
  if (!isPrint(v.kind) && v.kind !== 'strip' && doorZones(a).some((r) => overlap(r, b))) return 'door'
  for (const q of list) {
    if (q.id === v.id || q.kind === 'rug' || !overlap(footprint(q), b)) continue
    const base = elevation(q, list)
    if (y < base + dimensions(q).h - 0.015 && base < y + h - 0.015) return 'overlap'
  }
  return undefined
}
export function cable(a: Apartment, v: Piece, list: Piece[]) {
  if (v.kind !== 'strip') return
  const p =
    a.outlets.find((o) => o.id === v.outlet) ??
    a.outlets.slice().sort((u, b) => Math.hypot(u.x - v.x, u.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0]
  if (!p) return
  const length = Math.hypot(p.x - v.x, p.z - v.z) + Math.abs(p.y - elevation(v, list))
  const reach = leadMetres[v.size]!
  let cross = false
  for (const wall of a.walls) {
    if (wall.b == null) continue
    const coord = wall.axis === 'x' ? 'z' : 'x'
    const f = (wall.fixed - v[coord]) / (p[coord] - v[coord])
    if (!(f > 0 && f < 1)) continue
    const t = v[wall.axis] + (p[wall.axis] - v[wall.axis]) * f
    if (solidRuns(wall).some(([lo, hi]) => t >= lo && t <= hi)) cross = true
  }
  return { p, length, reach, cross }
}
/** Moving a supporting table also moves the objects it carries. */
export function rearrange(a: Apartment, list: Piece[], next: Piece) {
  const old = list.find((q) => q.id === next.id)
  const v = snap(a, next)
  return list.map((q) => {
    if (q.id === next.id) return v
    if (!old || !isSupport(old.kind) || restsOn(q, list) !== old) return q
    let x = q.x - old.x,
      z = q.z - old.z
    const rotate = (v.turn + 4 - old.turn) % 4
    for (let i = 0; i < rotate; i++) {
      const t = x
      x = z
      z = -t
    }
    return snap(a, { ...q, x: x + v.x, z: z + v.z, turn: (q.turn + rotate) % 4 })
  })
}
export function addPiece(
  a: Apartment,
  list: Piece[],
  kind: PieceKind,
  roomId?: number,
  preferredSize?: number,
  outletId?: number,
): Piece {
  // One tap picks the shortest lead that fits. Never override a chosen size.
  if (kind === 'strip' && preferredSize === undefined) {
    let fallback: Piece | undefined
    for (let index = 0; index < leadMetres.length; index++) {
      const option = addPiece(a, list, kind, roomId, index, outletId)
      fallback ??= option
      const lead = cable(a, option, list)
      if (lead && !lead.cross && lead.length <= lead.reach && !clash(a, list, option)) return option
    }
    if (fallback) return fallback
  }
  const size = preferredSize ?? 0
  const id = Math.max(0, ...list.map((p) => p.id)) + 1
  const preference = (r: Space) => {
    if (r.id === roomId) return 5
    if (kind === 'bed' || kind === 'nightstand') return r.kind === 'bed' ? 4 : occupiable(r) ? 2 : 0
    if (kind === 'fridge' || kind === 'washer')
      return ['entry', 'kitchen', 'dining'].includes(r.kind) ? 4 : occupiable(r) ? 1 : 0
    return r.kind === 'living' || r.kind === 'main' ? 3 : occupiable(r) ? 2 : 0
  }
  const rooms = a.rooms.slice().sort((a, b) => preference(b) - preference(a))
  const first = rooms[0]!
  const v: Piece = {
    id,
    kind,
    size,
    ...atCentre(first),
    turn: 0,
    finish:
      kind === 'rug'
        ? 1
        : kind === 'sofa'
          ? 2
          : kind === 'fridge' || kind === 'washer'
            ? 1
            : kind === 'lamp'
              ? 6
              : kind === 'art'
                ? 3
                : 0,
    ...(isLamp(kind) ? { light: true, kelvin: 3000, power: 0.85 } : {}),
  }
  if (kind === 'lamp' || kind === 'television') {
    for (const q of list
      .filter((q) => isSupport(q.kind))
      .sort((a, b) => Number(b.kind === 'desk') - Number(a.kind === 'desk'))) {
      const b = footprint(q)
      for (const sign of [1, -1, 0]) {
        const u = snap(a, { ...v, turn: q.turn, x: q.x + sign * b.w * 0.26, z: q.z + sign * b.d * 0.2 })
        if (restsOn(u, list) && !clash(a, list, u)) return u
      }
    }
  }
  if (kind === 'strip' && a.outlets.length) {
    const outlet =
      a.outlets.find((o) => o.id === outletId) ??
      a.outlets.find((o) => o.room === first.id) ??
      a.outlets[0]!
    v.outlet = outlet.id
    const room = a.rooms[outlet.room]!
    const [dx, dz] = (
      [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ] as const
    )[outlet.facing]!
    const doors = doorZones(a)
    let best: Piece | undefined
    let bestScore = Infinity
    // A sofa or a fixed counter can cover an outlet. Seek both along and away
    // from that wall. Never silently change the selected outlet or cord size.
    for (let step = 0; step <= 14; step++) {
      const gap = 0.12 + step * 0.115
      if (bestScore < gap - 0.01) break
      for (let i = 0; i <= 26; i++) {
        const along = Math.ceil(i / 2) * 0.12 * (i % 2 ? 1 : -1)
        if (Math.hypot(gap, along) > bestScore + 0.01) break
        for (const rotation of [0, 1]) {
          const u = {
            ...v,
            turn: (outlet.facing + rotation) % 4,
            x: round(outlet.x + dx * gap + dz * along),
            z: round(outlet.z + dz * gap - dx * along),
          }
          const b = footprint(u)
          if (!contains(room, b, 0.05) || clash(a, list, u)) continue
          const wire = cable(a, u, list)!
          if (wire.cross) continue
          const score =
            wire.length +
            (doors.some((d) => overlap(d, b)) ? 2 : 0) +
            (wire.length > wire.reach ? 2 : 0) +
            rotation * 0.025
          if (score < bestScore) {
            bestScore = score
            best = u
          }
        }
      }
    }
    if (best) return best
  }
  let candidate: Piece | undefined
  for (const r of rooms) {
    if (!preference(r)) continue
    if (kind === 'plant') {
      const w = dimensions(v).w
      for (const x of [r.x + 0.27 + w / 2, r.x + r.w - 0.27 - w / 2]) {
        const item = snap(a, { ...v, x, z: r.z + r.d - 0.38 - w / 2 })
        if (!clash(a, list, item)) return item
      }
    }
    if (isPrint(kind)) {
      for (const pt of [
        { x: r.x, z: r.z + r.d * 0.52 },
        { x: r.x + r.w, z: r.z + r.d * 0.55 },
        { x: r.x + r.w * 0.42, z: r.z },
      ]) {
        const u = snap(a, { ...v, ...pt })
        if (!clash(a, list, u)) return u
      }
      continue
    }
    for (const turn of kind === 'desk' || kind === 'sofa' || kind === 'fridge'
      ? [1, 3, 0, 2]
      : [0, 2, 1, 3]) {
      const b = footprint({ ...v, turn })
      const dx = r.w - b.w - 0.18,
        dz = r.d - b.d - 0.18
      if (dx < 0 || dz < 0) continue
      const options: Point[] = []
      const along = [0.5, 0.15, 0.85, 0, 1, 0.32, 0.68]
      if (kind === 'bed') along.unshift(0, 1)
      if (kind === 'rug' || kind === 'table') options.push(atCentre(r))
      for (const f of along) {
        const x = r.x + 0.09 + b.w / 2,
          z = r.z + 0.09 + b.d / 2
        options.push({
          x: x + dx * (turn === 1 ? 0 : turn === 3 ? 1 : f),
          z: z + dz * (turn === 0 ? 0 : turn === 2 ? 1 : f),
        })
      }
      if (kind === 'chair' || kind === 'table')
        for (const q of list.filter((q) => (kind === 'chair' ? q.kind === 'desk' : q.kind === 'sofa'))) {
          const ang = (q.turn * Math.PI) / 2
          if (turn === (q.turn + 2) % 4)
            options.unshift({ x: q.x + Math.sin(ang) * 0.74, z: q.z + Math.cos(ang) * 0.74 })
        }
      for (const pos of options) {
        const item = snap(a, { ...v, ...pos, turn })
        candidate ??= item
        if (!clash(a, list, item)) return item
      }
    }
  }
  // Fill available interior spaces as well as the perimeter. Keep a visible warning if no spot fits.
  for (const r of rooms.filter(occupiable)) {
    for (const turn of [0, 1]) {
      const b = footprint({ ...v, turn })
      for (let x = r.x + b.w / 2 + 0.09; x < r.x + r.w - b.w / 2 - 0.04; x += 0.17)
        for (let z = r.z + b.d / 2 + 0.09; z < r.z + r.d - b.d / 2 - 0.04; z += 0.17) {
          const u = snap(a, { ...v, turn, x, z })
          if (!clash(a, list, u)) return u
        }
    }
  }
  return candidate ?? snap(a, v)
}
export function furnish(a: Apartment) {
  const list: Piece[] = []
  const living = a.rooms.find((r) => r.kind === 'living')
  const make = (k: PieceKind, room?: number, size?: number) => {
    const item = addPiece(a, list, k, room, size)
    const ref = a.evidence?.room
    if (k === 'bed' && ref) item.finish = 1
    if (k === 'desk' || k === 'table')
      item.finish = ref?.desk === 'ivory' ? 1 : ref?.desk === 'dark' ? 5 : 0
    if (k === 'sofa') item.finish = ref?.zone === 'living' ? (ref.trees ? 1 : 4) : a.seed % 3 === 0 ? 1 : 2
    if (isLamp(k)) item.light = false
    if (!clash(a, list, item)) list.push(item)
  }
  const bedroom = a.rooms.find((r) => r.kind === 'bed') ?? a.rooms.find((r) => r.kind === 'main')
  const chairAt = (desk: Piece, id: number): Piece => {
    const theta = (desk.turn * Math.PI) / 2
    return {
      kind: 'chair',
      turn: (desk.turn + 2) % 4,
      id,
      size: 0,
      finish: 1,
      x: desk.x + Math.sin(theta) * 0.59,
      z: desk.z + Math.cos(theta) * 0.59,
    }
  }
  // The photo faces +z. Accommodate both hands of a bedroom if circulation allows.
  const ref = a.evidence?.bed ?? a.evidence?.room
  if (
    bedroom &&
    ref?.zone === 'bed' &&
    (ref.bedSide || ref.desk === 'ivory') &&
    bedroom.d > 2.7 &&
    bedroom.w > 2.35
  ) {
    const b = bedroom
    const left = ref.bedSide === 'left'
    const offset = a.area > 40 ? 0.71 : 0.59
    const near = snap(a, {
      id: 1,
      kind: 'bed',
      finish: 1,
      x: b.x + (left ? b.w - offset : offset),
      z: b.z + b.d - 1.58,
      turn: 2,
      size: a.area > 40 ? 1 : 0,
    })
    const table = snap(a, {
      id: 2,
      kind: 'desk',
      finish: ref.desk === 'oak' ? 0 : ref.desk === 'dark' ? 5 : 1,
      x: b.x + (left ? 0.39 : b.w - 0.39),
      z: b.z + b.d - 0.84,
      turn: left ? 1 : 3,
      size: 0,
    })
    if (!clash(a, [], near) && !clash(a, [near], table) && !clash(a, [near, table], chairAt(table, 3)))
      list.push(near, table)
  }
  if (!list.length) {
    make('bed', undefined, a.area > 40 ? 1 : 0)
    make('desk', bedroom?.id, a.area < 23 ? 1 : 0)
  }
  make('lamp')
  const desk = list.find((q) => q.kind === 'desk')
  if (desk) {
    const seat = chairAt(desk, list.length + 1)
    if (!clash(a, list, seat)) list.push(seat)
  }
  if (living) make('sofa', living.id, living.w < 3 ? 1 : 0)
  if (living || a.area > 20) make('rug', living?.id, a.area > 36 ? 2 : 0)
  if (living) make('table', living.id)
  make('plant')
  make('art', living?.id)
  make('fridge')
  if (a.area > 28) {
    make('shelf', living?.id, 1)
    if (living) make('standing', living.id)
    make('nightstand', bedroom?.id, 1)
  }
  return list
}
/** Migrate the old north-window sketch on first open. Do not alter its original saved record. */
export function fromSketch(a: Apartment, layout: string, old: Placed[]) {
  const f = floorOf(layout, a.area)
  return old.slice(0, 60).flatMap((v, i) => {
    if (
      !v ||
      !Number.isFinite(v.x) ||
      !Number.isFinite(v.y) ||
      !['single', 'semi', 'double', 'desk', 'sofa', 'table', 'fridge', 'washer', 'closet'].includes(v.kind)
    )
      return []
    const [w, d] = spanOf(v)
    const kind: PieceKind =
      v.kind === 'closet'
        ? 'cabinet'
        : ['single', 'semi', 'double'].includes(v.kind)
          ? 'bed'
          : (v.kind as PieceKind)
    return [
      snap(a, {
        id: i + 1,
        kind,
        size: v.kind === 'double' ? 2 : v.kind === 'semi' ? 1 : 0,
        x: ((v.x + w / 2) * a.width) / f.width,
        z: (1 - (v.y + d / 2) / f.depth) * a.depth,
        turn: v.turned ? 1 : 0,
        finish: 0,
      }),
    ]
  })
}
