import { sunAt } from '../sun.js'
import { limit, wallPoint, type Apartment, type Point, type Bounds } from './plan.js'

export const rad = Math.PI / 180
export function solarRay(a: Apartment, hour: number, month: number) {
  const { azimuth, height } = sunAt(hour, month, a.lat, a.lng)
  const diff = (azimuth - (a.direction ?? 180)) * rad
  return { azimuth, height, x: -Math.sin(diff), z: Math.cos(diff), y: Math.tan(height * rad) }
}
export const clockJp = (h: number) => {
  const minutes = Math.round(h * 60)
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}
/** Clip projected light to its room. Beam polygons, window jambs and 3D use identical world coordinates. */
function clip(poly: Point[], box: Bounds) {
  const edge = (idx: 'x' | 'z', value: number, dir: number) => {
    const next: Point[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!,
        b = poly[(i + 1) % poly.length]!
      const keep = (a[idx] - value) * dir >= 0
      if (keep) next.push(a)
      if (keep !== (b[idx] - value) * dir >= 0) {
        const k = (value - a[idx]) / (b[idx] - a[idx])
        next.push({ x: a.x + k * (b.x - a.x), z: a.z + k * (b.z - a.z) })
      }
    }
    poly = next
  }
  edge('x', box.x, 1)
  edge('x', box.x + box.w, -1)
  edge('z', box.z, 1)
  edge('z', box.z + box.d, -1)
  return poly
}
export type CurtainMap = Record<number, number | { cover: number; type: string }>
export function daylight(a: Apartment, hour: number, month: number, curtains: CurtainMap = {}) {
  const ray = solarRay(a, hour, month)
  const patches: { points: Point[]; room: number; window: number; surface: 'wall' | 'floor' }[] = []
  if (a.direction === undefined || ray.height <= 0) return patches
  for (const wall of a.walls) {
    const glass = wall.opening
    if (glass?.kind !== 'window') continue
    const incidence = -(wall.axis === 'x' ? ray.z : ray.x) * wall.inside
    if (incidence <= 0.025) continue
    const mask = curtains[wall.id] ?? 0
    const shade = typeof mask === 'number' ? mask : mask.type === 'sheer' ? 0 : mask.cover
    const blind = typeof mask !== 'number' && mask.type === 'blind'
    const open = 1 - limit(blind ? 0 : shade, 0, 1)
    let high = glass.top - (blind ? (glass.top - glass.sill) * shade : 0),
      low = glass.sill
    if (a.balcony && wall.axis === 'x' && wall.fixed === a.depth) {
      // Same deck and solid parapet as the 3D cutaway. The side edge can shorten the overhang.
      const span = ray.x === 0 ? Infinity : (ray.x < 0 ? glass.at : a.width - glass.at) / Math.abs(ray.x)
      high = Math.min(high, a.height + 0.01 - ray.y * Math.min(span, a.balcony / incidence))
      if (a.rail === 'panel')
        low = Math.max(low, 0.95 - ray.y * Math.min(span, (a.balcony - 0.14) / incidence))
    }
    if (open <= 0.01 || high - low < 0.006) continue
    const project = (t: number, y: number) => {
      const p = wallPoint(wall, t)
      return { x: p.x - (ray.x * y) / ray.y, z: p.z - (ray.z * y) / ray.y }
    }
    for (const sign of [-1, 1]) {
      const x = glass.at + sign * 0.025,
        end = glass.at + (sign * glass.span * open) / 2 - 0.025 * sign
      if (Math.abs(end - x) < 0.02) continue
      const points = clip(
        [project(x, low), project(end, low), project(end, high), project(x, high)],
        a.rooms[wall.a]!,
      )
      if (points.length > 2) patches.push({ room: wall.a, window: wall.id, points, surface: 'floor' })
      else {
        // At low sun the beam may end on an opposite wall before ever reaching the floor.
        // Show its footprint as a narrow band on that wall, never as sunlight across the whole floor.
        const r = a.rooms[wall.a]!
        const hit = (at: number) => {
          const p = wallPoint(wall, at)
          const tx =
            Math.abs(ray.x) < 0.0001
              ? Infinity
              : (ray.x > 0 ? p.x - r.x : r.x + r.w - p.x) / Math.abs(ray.x)
          const tz =
            Math.abs(ray.z) < 0.0001
              ? Infinity
              : (ray.z > 0 ? p.z - r.z : r.z + r.d - p.z) / Math.abs(ray.z)
          const t = Math.min(tx, tz)
          return { x: p.x - ray.x * t, z: p.z - ray.z * t, axis: tx < tz ? 'x' : 'z' }
        }
        const a1 = hit(x),
          b1 = hit(end)
        const near = (p: Point) => ({ x: p.x + ray.x * 0.13, z: p.z + ray.z * 0.13 })
        const edge = [a1]
        if (a1.axis !== b1.axis)
          edge.push({ x: ray.x > 0 ? r.x : r.x + r.w, z: ray.z > 0 ? r.z : r.z + r.d, axis: 'corner' })
        edge.push(b1)
        patches.push({
          room: wall.a,
          window: wall.id,
          surface: 'wall',
          points: clip([...edge, ...edge.map(near).reverse()], r),
        })
      }
    }
  }
  return patches
}
export function lightHours(a: Apartment, month: number) {
  const ranges: { start: number; end: number }[] = []
  for (let n = 0; n <= 144; n++) {
    const hour = n / 6
    if (!daylight(a, hour, month).length) continue
    const last = ranges.at(-1)
    if (last && hour - last.end < 0.001) last.end = hour + 1 / 6
    else ranges.push({ start: hour, end: hour + 1 / 6 })
  }
  return ranges
}
export function sunriseSet(a: Apartment, month: number) {
  let rise = 6,
    set = 18
  for (let n = 0; n <= 288; n++) {
    const h = n / 12
    if (solarRay(a, h, month).height <= 0) continue
    rise = h
    break
  }
  for (let n = 288; n >= 0; n--) {
    const h = n / 12
    if (solarRay(a, h, month).height <= 0) continue
    set = h
    break
  }
  return { rise, set }
}
