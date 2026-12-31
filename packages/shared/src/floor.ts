import type { Lang } from './domain.js'
import { pick } from './finderText.js'

export const roomKeys = [
  'main',
  'bed',
  'living',
  'kitchen',
  'hall',
  'bath',
  'toilet',
  'entrance',
  'balcony',
] as const
export type RoomKey = (typeof roomKeys)[number]
/** Metres, measured from the top left corner of the home. */
export type Room = { id: string; key: RoomKey; x: number; y: number; w: number; h: number }
export type Floor = { width: number; depth: number; rooms: Room[]; balcony: Room }
const JO = 1.62
const round = (n: number, by = 0.05) => Math.round(n / by) * by

/** A typical arrangement for the layout and floor area. It is a guide, not the landlord's drawing. */
export function floorOf(layout: string, sizeSqm: number): Floor {
  const count = Math.max(1, Math.min(3, Number(/^\d/.exec(layout)?.[0] ?? 1)))
  const living = layout.includes('LDK')
  const dining = !living && layout.includes('DK')
  const area = Math.max(10, Math.min(120, sizeSqm || 22))
  const cells = count + Number(living)
  const width = round(Math.sqrt(area * (cells === 1 ? 0.42 : cells === 2 ? 0.8 : 1)))
  const depth = area / width
  const wet = Math.min(1.7, width * 0.48)
  const service = Math.max(2.5, depth * (dining ? 0.48 : cells === 1 ? 0.36 : 0.33))
  const open = depth - service
  const rooms: Room[] = []
  const names: RoomKey[] = [
    ...(living ? (['living'] as const) : []),
    ...Array.from({ length: count }, (): RoomKey => (cells === 1 ? 'main' : 'bed')),
  ]
  const lines = names.length > 3 ? [names.slice(0, 2), names.slice(2)] : [names]
  lines.forEach((line, row) => {
    const h = open / lines.length
    const share = line.map((k): number => (k === 'living' ? 1.5 : 1)),
      total = share.reduce((a, b) => a + b)
    let x = 0
    line.forEach((key, i) => {
      const w = (width * share[i]!) / total
      rooms.push({ id: key + row + i, key, x, y: row * h, w, h })
      x += w
    })
  })
  const bath = service * 0.62
  rooms.push(
    { id: 'bath', key: 'bath', x: 0, y: open, w: wet, h: bath },
    { id: 'toilet', key: 'toilet', x: 0, y: open + bath, w: wet, h: service - bath },
    { id: 'kitchen', key: living ? 'hall' : 'kitchen', x: wet, y: open, w: width - wet, h: service - 1 },
    { id: 'entrance', key: 'entrance', x: wet, y: depth - 1, w: width - wet, h: 1 },
  )
  return {
    width,
    depth,
    rooms,
    balcony: { id: 'balcony', key: 'balcony', x: 0, y: -1.1, w: width, h: 1.1 },
  }
}
export const roomSqm = (r: Room) => Math.round(r.w * r.h * 10) / 10
export const roomJo = (r: Room) => Math.round((r.w * r.h * 10) / JO) / 10
export function roomName(key: RoomKey, lang: Lang) {
  const l = pick(lang)
  return {
    main: l('房间', '洋室', 'Room'),
    bed: l('卧室', '洋室', 'Bedroom'),
    living: l('客厅厨房', 'LDK', 'Living and kitchen'),
    kitchen: l('厨房', 'キッチン', 'Kitchen'),
    hall: l('过道、洗漱', '廊下・洗面', 'Hall and washbasin'),
    bath: l('浴室', '浴室', 'Bath'),
    toilet: l('厕所', 'トイレ', 'Toilet'),
    entrance: l('玄关', '玄関', 'Entrance'),
    balcony: l('阳台', 'バルコニー', 'Balcony'),
  }[key]
}
export const furnitureKinds = [
  'single',
  'semi',
  'double',
  'desk',
  'sofa',
  'table',
  'fridge',
  'washer',
  'closet',
] as const
export type FurnitureKind = (typeof furnitureKinds)[number]
/** Common sizes sold in Japan, in metres. */
export const furnitureSize: Record<FurnitureKind, readonly [w: number, h: number]> = {
  single: [0.97, 1.95],
  semi: [1.2, 1.95],
  double: [1.4, 1.95],
  desk: [1, 0.6],
  sofa: [1.4, 0.8],
  table: [0.75, 0.5],
  fridge: [0.5, 0.6],
  washer: [0.6, 0.6],
  closet: [0.8, 0.5],
}
export function furnitureName(k: FurnitureKind, lang: Lang) {
  const l = pick(lang)
  return {
    single: l('单人床', 'シングルベッド', 'Single bed'),
    semi: l('加宽单人床', 'セミダブル', 'Wide single bed'),
    double: l('双人床', 'ダブルベッド', 'Double bed'),
    desk: l('书桌', '机', 'Desk'),
    sofa: l('沙发', 'ソファ', 'Sofa'),
    table: l('矮桌', 'ローテーブル', 'Low table'),
    fridge: l('冰箱', '冷蔵庫', 'Fridge'),
    washer: l('洗衣机', '洗濯機', 'Washer'),
    closet: l('衣柜', 'ワードローブ', 'Wardrobe'),
  }[k]
}
export type Placed = { kind: FurnitureKind; x: number; y: number; turned?: boolean }
export const spanOf = (p: Placed): [number, number] => {
  const [w, h] = furnitureSize[p.kind]
  return p.turned ? [h, w] : [w, h]
}
/** Keeps a piece inside the outer walls, on a 5 cm grid. */
export function settle(f: Floor, p: Placed): Placed {
  const [w, h] = spanOf(p)
  const within = (n: number, max: number) => round(Math.max(0, Math.min(n, max)))
  return { ...p, x: within(p.x, f.width - w), y: within(p.y, f.depth - h) }
}
export function addFurniture(f: Floor, list: readonly Placed[], kind: FurnitureKind): Placed {
  const wanted: Partial<Record<FurnitureKind, RoomKey[]>> = {
    fridge: ['living', 'kitchen'],
    washer: ['hall', 'kitchen'],
    sofa: ['living'],
    table: ['living'],
  }
  const home =
    f.rooms.find((r) => wanted[kind]?.includes(r.key)) ??
    f.rooms.find((r) => r.key === 'main' || r.key === 'bed') ??
    f.rooms[0]!
  let first: Placed | undefined
  // The first free place in the bedroom, turned if that is what makes it fit.
  for (const turned of [false, true])
    for (let y = home.y; y < home.y + home.h; y += 0.2)
      for (let x = home.x; x < home.x + home.w; x += 0.2) {
        const p = settle(f, { kind, x, y, turned })
        first ??= p
        if (!trouble(f, [...list, p], list.length)) return p
      }
  return first!
}
const GAP = 0.06
/** Why a piece cannot stand there: it crosses a wall, or another piece is in the way. */
export function trouble(f: Floor, list: readonly Placed[], i: number): 'wall' | 'overlap' | undefined {
  const p = list[i]!
  const [w, h] = spanOf(p)
  const inside = f.rooms.some(
    (r) => p.x >= r.x - GAP && p.y >= r.y - GAP && p.x + w <= r.x + r.w + GAP && p.y + h <= r.y + r.h + GAP,
  )
  if (!inside) return 'wall'
  return list.some((q, n) => {
    if (n === i) return false
    const [qw, qh] = spanOf(q)
    return p.x < q.x + qw - GAP && q.x < p.x + w - GAP && p.y < q.y + qh - GAP && q.y < p.y + h - GAP
  })
    ? 'overlap'
    : undefined
}
/** Two fictional homes carry an empty-room photo with an AI-furnished twin. */
export const stagedSample = (p: { art: number; photos: readonly unknown[] }) =>
  !p.photos.length && p.art % 10 === 3
    ? { empty: '/rooms/empty.webp', staged: '/rooms/staged.webp' }
    : undefined
