import { homes as homeRows } from './homes.data.js'
import { cityNumber } from './listingId.js'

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

// Only the fictional, stable Tokyo IDs carry extra measurements. Never infer a view from a real address.
let decoded: CityHome[] | undefined
export function cityHomes() {
  if (decoded) return decoded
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
  decoded = homes
  return homes
}
export function cityFacts(id: string) {
  const n = cityNumber(id)
  return n === undefined ? undefined : cityHomes()[n]
}
