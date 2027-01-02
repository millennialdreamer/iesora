import { limit, type Cut, type Evidence, type Point } from './plan.js'

/** Small, bounded CPU-only analysis shared by server thumbnails and optional on-device imports. */
export type Raster = { width: number; height: number; data: Uint8Array | Uint8ClampedArray }
function pixels({ width: w, height: h, data }: Raster) {
  if (w < 36 || h < 36 || w > 640 || h > 640 || data.length !== w * h * 4) return
  const light = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const k = i * 4
    light[i] = data[k + 3]! < 64 ? 255 : (data[k]! * 54 + data[k + 1]! * 183 + data[k + 2]! * 19) >> 8
  }
  return light
}
type Stroke = { pos: number; from: number; to: number; size: number; amount: number }
function strokes(gray: Uint8Array, w: number, h: number, horizontal: boolean) {
  const width = horizontal ? w : h,
    height = horizontal ? h : w
  const lines: Stroke[] = []
  for (let row = 0; row < height; row++) {
    let start = -1,
      last = -1,
      n = 0,
      longest = 0,
      run = 0
    for (let i = 0; i < width; i++) {
      const index = horizontal ? row * w + i : i * w + row
      if (gray[index]! > 110) {
        run = 0
        continue
      }
      if (start < 0) start = i
      last = i
      n++
      run++
      longest = Math.max(longest, run)
    }
    if (
      n < width * 0.12 ||
      longest < width * 0.09 ||
      last - start < width * 0.15 ||
      n < (last - start) * 0.44
    )
      continue
    const old = lines.at(-1)
    if (old && row - old.pos <= old.size / 2 + 2) {
      old.pos = (old.pos * old.size + row) / (old.size + 1)
      old.size++
      if (n > old.amount) {
        old.from = start
        old.to = last
        old.amount = n
      }
    } else lines.push({ pos: row, from: start, to: last, amount: n, size: 1 })
  }
  return lines.filter((l) => l.size <= height * 0.075)
}
/** A pair of narrow vertical slots on light paper/a pale faceplate is only a candidate, never verified wiring. */
function socketMarks(gray: Uint8Array, w: number, h: number, plan: boolean): Point[] {
  const marks: Point[] = []
  const bright = (u: number, v: number) => gray[v * w + u]! > (plan ? 166 : 132)
  for (let y = 4; y < h - 13; y++) {
    if (!plan && (y < h * 0.45 || y > h * 0.9)) continue
    for (let x = 4; x < w - 16; x++) {
      if (gray[y * w + x]! > 75 || !bright(x, y - 1) || !bright(x - 1, y) || !bright(x + 2, y)) continue
      let len = 1
      while (len < 10 && gray[(y + len) * w + x]! < 108) len++
      if (len < 3 || len > 8 || !bright(x, y + len)) continue
      for (let dx = 3; dx < Math.min(len * 2 + 1, 11); dx++) {
        if (!bright(x + dx, y - 1) || !bright(x + dx, y + len) || !bright(x + dx + 2, y)) continue
        let hit = true
        for (let i = 0; i < len; i++)
          if (gray[(y + i) * w + x + dx]! > 96 || !bright(x + 2, y + i)) hit = false
        if (!hit) continue
        marks.push({ x: x + dx * 0.5, z: y + len * 0.5 })
        x += dx + 1
        break
      }
      if (marks.length > 18) return []
    }
  }
  return marks
}
const round = (v: number) => Math.round(v * 1000) / 1000
/** Requires an axis-aligned closed frame and at least one interior stroke. Reject ambiguous images. */
export function inspectPlan(r: Raster): Evidence['plan'] {
  const gray = pixels(r)
  if (!gray) return
  const { width: w, height: h } = r
  const horizontal = strokes(gray, w, h, true),
    vertical = strokes(gray, w, h, false)
  if (horizontal.length < 2 || vertical.length < 2) return
  const borders = (a: Stroke[]) => {
    const longest = Math.max(...a.map((l) => l.amount))
    const rows = a.filter((l) => l.amount > longest * 0.57)
    return [rows[0]!.pos, rows.at(-1)!.pos] as const
  }
  const [x1, x2] = borders(vertical),
    [y1, y2] = borders(horizontal)
  const dx = x2 - x1,
    dy = y2 - y1
  if (dx < w * 0.24 || dy < h * 0.24 || dx / dy < 0.28 || dx / dy > 3.1) return
  const cuts: Cut[] = []
  for (const [list, axis, origin, len, start, span] of [
    [horizontal, 'x', y1, dy, x1, dx],
    [vertical, 'z', x1, dx, y1, dy],
  ] as const) {
    for (const s of list) {
      const at = (s.pos - origin) / len
      if (at < 0.065 || at > 0.935) continue
      const from = limit((s.from - start) / span, 0, 1),
        to = limit((s.to - start) / span, 0, 1)
      if (to - from < 0.16) continue
      cuts.push({ axis, at: round(at), from: round(from), to: round(to) })
    }
  }
  if (!cuts.length || cuts.length > 48) return
  const marks = socketMarks(gray, w, h, true)
    .map(({ x, z }) => ({ x: round((x - x1) / dx), z: round((z - y1) / dy) }))
    .filter(({ x, z }) => x > 0 && x < 1 && z > 0 && z < 1)
  return { aspect: round(dx / dy), cuts, marks }
}
type Swatch = readonly [number, number, number, number]
/** Median of a region. Exclude clipped highlights, foreground objects and deep shadows where possible. */
export function sampleTone(r: Raster, [x1, y1, x2, y2]: Swatch, gain = 1) {
  const values = [[] as number[], [] as number[], [] as number[]]
  for (let y = Math.floor(r.height * y1); y < Math.ceil(r.height * y2); y += 2) {
    for (let x = Math.floor(r.width * x1); x < Math.ceil(r.width * x2); x += 2) {
      const row = (y * r.width + x) * 4
      for (let c = 0; c < 3; c++) values[c]!.push(r.data[row + c]!)
    }
  }
  return (
    '#' +
    values
      .map((arr) =>
        Math.round(limit((arr.sort((a, b) => a - b)[arr.length >> 1] ?? 168) * gain, 17, 249))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
function patch(r: Raster, gray: Uint8Array, wall: boolean) {
  let best = -Infinity,
    texture = 0,
    vertical = 0,
    neutral = false,
    area: Swatch = [0, 0, 1, 1]
  for (let iy = wall ? 1 : 8; iy < (wall ? 6 : 11); iy++)
    for (let ix = 0; ix < 9; ix++) {
      const x0 = ix / 9,
        x1 = (ix + 1) / 9,
        y0 = iy / 11,
        y1 = (iy + 1) / 11
      let n = 0,
        mean = 0,
        horiz = 0,
        vert = 0,
        red = 0,
        blue = 0
      for (let y = Math.max(1, Math.floor(r.height * y0)); y < Math.floor(r.height * y1); y++)
        for (let x = Math.max(1, Math.floor(r.width * x0)); x < Math.floor(r.width * x1); x++) {
          const i = y * r.width + x,
            g = gray[i]!
          mean += g
          horiz += Math.abs(g - gray[i - 1]!)
          vert += Math.abs(g - gray[i - r.width]!)
          red += r.data[i * 4]!
          blue += r.data[i * 4 + 2]!
          n++
        }
      if (!n) continue
      mean /= n
      vert /= n
      horiz /= n
      const warmth = (red - blue) / n,
        grain = vert + horiz
      const score = wall
        ? (ix === 0 || ix === 8 ? 16 : 0) -
          Math.abs(mean - 194) * 0.49 -
          Math.abs(warmth - 7) * 0.6 -
          Math.min(grain, 32) * 1.9
        : (iy - 8) * 6 -
          Math.abs(mean - 161) * 0.35 -
          Math.abs(warmth - 39) * 0.65 -
          Math.abs(grain - 7) * 0.7 -
          Math.abs(ix - 4) * 2
      if (score > best) {
        best = score
        area = [x0, y0, x1, y1]
        texture = grain
        vertical = horiz / (vert + 0.5)
        neutral = Math.abs(warmth) < 9
      }
    }
  return { color: sampleTone(r, area, wall ? 1.12 : 1.07), texture, vertical, neutral }
}
export function inspectBalcony(r: Raster): Evidence['balcony'] {
  const gray = pixels(r)
  if (!gray) return
  const { width: w, height: h } = r
  let bars = 0,
    lit = 0,
    mean = 0
  for (let i = 0; i < w; i++) {
    let run = 0
    for (let j = Math.floor(h * 0.34); j < Math.floor(h * 0.8); j++) {
      const n = w * j + i
      if (i > 2 && gray[n - 3]! - gray[n]! > 38) run++
      if (gray[n]! > 160) lit++
      mean++
    }
    if (run > h * 0.16) bars++
  }
  return {
    rail: bars > 8 ? 'bars' : lit / mean > 0.49 ? 'glass' : 'panel',
    floor: sampleTone(r, [0.21, 0.78, 0.81, 0.99]),
    trim: sampleTone(r, [0.2, 0.48, 0.8, 0.53]),
  }
}
/** Infer a bright window bay from connected high-value columns, and sample the actual colour palette.
 * Do not assign a wall to the photo or infer absolute lengths from pixels. */
export function inspectRoom(r: Raster): Evidence['room'] {
  const gray = pixels(r)
  if (!gray) return
  const { width: w, height: h } = r
  const avg = gray.reduce((a, b) => a + b, 0) / gray.length
  const threshold = limit(avg + 44, 165, 246)
  const edges = strokes(gray, w, h, false).length
  let best = 0,
    start = -1,
    left = 0,
    right = 0,
    gap = 0,
    weight = 0
  for (let x = 0; x <= w; x++) {
    let n = 0
    if (x < w) for (let y = Math.floor(h * 0.1); y < h * 0.78; y++) if (gray[y * w + x]! > threshold) n++
    if (n > h * 0.23) {
      if (start < 0) start = x
      weight += n
      gap = 0
    } else gap++
    if (start >= 0 && (gap > w * 0.024 || x === w)) {
      const end = x - gap
      if (weight > best && end - start > w * 0.077 && end - start < w * 0.88) {
        best = weight
        left = start
        right = end
      }
      weight = 0
      start = -1
      gap = 0
    }
  }
  const marks = socketMarks(gray, w, h, false).filter((q) => q.z > h * 0.54)
  const plate = marks.length === 1 ? round(marks[0]!.x / w) : undefined
  const wall = patch(r, gray, true),
    floor = patch(r, gray, false)
  let base = 0,
    green = 0,
    count = 0,
    panes = 1,
    dark = false
  if (best) {
    for (let y = Math.floor(h * 0.27); y < h * 0.95; y++) {
      let n = 0
      for (let x = left; x <= right; x++) {
        const i = y * w + x
        if (gray[i]! > threshold) n++
        if (r.data[i * 4 + 1]! > r.data[i * 4]! + 6 && r.data[i * 4 + 1]! > r.data[i * 4 + 2]! + 14) green++
        count++
      }
      if (n > (right - left) * 0.42) base = y
    }
    for (let x = left + 3; x < right - 3; x++) {
      let n = 0
      for (let y = Math.floor(h * 0.22); y < base; y++) if (gray[y * w + x]! < threshold - 38) n++
      const band = n > Math.max(5, (base - h * 0.22) * 0.68)
      if (band && !dark) panes++
      dark = band
    }
  }
  return {
    floor: floor.color,
    wall: wall.color,
    edges,
    plate,
    paper:
      wall.texture > 16
        ? 'stone'
        : wall.vertical > 1.65
          ? 'stripe'
          : wall.texture > 6
            ? 'linen'
            : wall.texture > 1.3
              ? 'cross'
              : 'smooth',
    grain: floor.neutral && floor.texture < 4 ? 'stone' : 'plank',
    ...(best
      ? {
          bright: round(1 - (left + right) / (w * 2)),
          width: round(limit((right - left) / w + 0.13, 0.3, 0.86)),
          panes: Math.min(4, panes),
          sill: round(limit((0.86 - base / h) * 2.92, 0.09, 1.05)),
          trees: green > count * 0.055,
          trim: sampleTone(r, [Math.max(0, left / w - 0.022), 0.27, Math.max(0.01, left / w), 0.54]),
        }
      : {}),
  }
}
