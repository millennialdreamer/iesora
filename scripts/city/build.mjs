// Turns the regional OpenStreetMap tiles in scripts/maps/data into the city the search map draws,
// and fills it with made-up homes. What each home is near or can see is measured on the real map.
// Run: node scripts/city/build.mjs   Writes apps/web/src/city/{ground,homes}.data.ts
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { VectorTile } from '../maps/node_modules/@mapbox/vector-tile/index.js'
import Pbf from '../maps/node_modules/pbf/index.js'
import { railNet, facingAngle } from '../../packages/shared/dist/index.js'

const X0 = 3634,
  Y0 = 1611,
  NX = 6,
  NY = 4
const UNIT = 4096 // map units in one zoom-12 tile, about 1.9 m each
const G = 512,
  W = NX * G,
  H = NY * G,
  CELL = UNIT / G
const METRES = (40075016.7 * Math.cos((35.67 * Math.PI) / 180)) / 4096 / G // metres in one grid cell
const toUnit = (lat, lng) => {
  const s = Math.sin((lat * Math.PI) / 180)
  return [
    (((lng + 180) / 360) * 4096 - X0) * UNIT,
    ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 4096 - Y0) * UNIT,
  ]
}
const toPoint = (x, y) => {
  const n = Math.PI * (1 - (2 * (y / UNIT + Y0)) / 4096)
  return [(Math.atan(Math.sinh(n)) * 180) / Math.PI, ((x / UNIT + X0) / 4096) * 360 - 180]
}
let seed = 20270101
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pickBy = (rows) => {
  let r = random() * rows.reduce((a, [, w]) => a + w, 0)
  for (const [v, w] of rows) if ((r -= w) < 0) return v
  return rows.at(-1)[0]
}

/* 1. Read the tiles */
const features = []
const root = resolve('scripts/maps/data')
for (const f of readdirSync(root).filter((n) => /^12-.*\.pbf$/.test(n))) {
  const [, tx, ty] = f.replace('.pbf', '').split('-').map(Number)
  if (tx < X0 || tx >= X0 + NX || ty < Y0 || ty >= Y0 + NY) continue
  let data = readFileSync(resolve(root, f))
  if (data[0] === 31) data = gunzipSync(data)
  const { layers } = new VectorTile(new Pbf(data))
  for (const [layer, l] of Object.entries(layers))
    for (let i = 0; i < l.length; i++) {
      const v = l.feature(i),
        k = UNIT / v.extent
      features.push({
        layer,
        type: v.type,
        p: v.properties,
        tile: [tx, ty],
        lines: v
          .loadGeometry()
          .map((r) => r.map((q) => [q.x * k + (tx - X0) * UNIT, q.y * k + (ty - Y0) * UNIT])),
      })
    }
}
const area = (r) =>
  Math.abs(
    r.reduce((a, [x, y], i) => {
      const [u, v] = r[(i + 1) % r.length]
      return a + x * v - u * y
    }, 0) / 2,
  )
const square = (UNIT / G / METRES) ** -2 // square metres in one square unit
const size = (f) => area(f.lines[0]) * square
const of = (layer, test) => features.filter((f) => f.layer === layer && test(f.p, f))
const poly = (f) => f.type === 3

const sea = of('water', (p) => p.class === 'ocean')
const river = of('water', (p) => p.class === 'river')
const pond = of('water', (p, f) => (p.class === 'lake' || p.class === 'pond') && size(f) > 6000)
const stream = of('waterway', (p) => p.class === 'river' && p.brunnel !== 'tunnel')
const park = [
  ...of(
    'landcover',
    (p, f) =>
      poly(f) &&
      ['park', 'garden', 'forest', 'wood', 'golf_course', 'recreation_ground', 'grassland'].includes(
        p.subclass,
      ) &&
      size(f) > 4000,
  ),
  ...of('landuse', (p, f) => poly(f) && (p.class === 'zoo' || p.class === 'cemetery') && size(f) > 4000),
]
const strollable = park.filter(
  (f) => !['golf_course'].includes(f.p.subclass) && f.p.class !== 'cemetery' && size(f) > 9000,
)
const campus = of('landuse', (p, f) => poly(f) && /university|college/.test(p.class) && size(f) > 6000)
const hospital = of('landuse', (p, f) => poly(f) && p.class === 'hospital')
const noHomes = [
  ...park,
  ...sea,
  ...river,
  ...pond,
  ...campus,
  ...hospital,
  ...of(
    'landuse',
    (p, f) =>
      poly(f) && /military|stadium|railway|industrial|theme_park|school|pitch|cemetery/.test(p.class),
  ),
  ...of('aeroway', (p, f) => poly(f)),
  ...of('landcover', (p, f) => poly(f) && p.class === 'farmland'),
]
const railway = of('transportation', (p) => /^(rail|transit)$/.test(p.class) && p.brunnel !== 'tunnel')
const road = (rx) =>
  of('transportation', (p, f) => f.type === 2 && rx.test(p.class) && p.brunnel !== 'tunnel' && !p.ramp)
const highway = road(/^motorway$/),
  main = road(/^(trunk|primary)$/),
  middle = road(/^(secondary|tertiary)$/),
  lane = road(/^minor$/)

/* 2. Grids: masks and how far every cell is from each kind of place */
const d = (f, close) =>
  f.lines
    .map(
      (r) =>
        'M' +
        r.map(([x, y]) => (x / CELL).toFixed(1) + ' ' + (y / CELL).toFixed(1)).join('L') +
        (close ? 'Z' : ''),
    )
    .join('')
async function mask(shapes, lines = [], width = 1.2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#000"/>${shapes.map((f) => `<path d="${d(f, true)}" fill="#fff" fill-rule="evenodd"/>`).join('')}${lines.map((f) => `<path d="${d(f)}" fill="none" stroke="#fff" stroke-width="${width}"/>`).join('')}</svg>`
  const { data } = await sharp(Buffer.from(svg), { unlimited: true })
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(data.length, W * H)
  return data
}
function distance(m) {
  const o = new Float32Array(W * H).fill(1e6),
    D = Math.SQRT2
  for (let i = 0; i < o.length; i++) if (m[i] > 90) o[i] = 0
  const relax = (i, j, c) => {
    if (o[j] + c < o[i]) o[i] = o[j] + c
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (x) relax(i, i - 1, 1)
      if (y) {
        relax(i, i - W, 1)
        if (x) relax(i, i - W - 1, D)
        if (x < W - 1) relax(i, i - W + 1, D)
      }
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x
      if (x < W - 1) relax(i, i + 1, 1)
      if (y < H - 1) {
        relax(i, i + W, 1)
        if (x < W - 1) relax(i, i + W + 1, D)
        if (x) relax(i, i + W - 1, D)
      }
    }
  for (let i = 0; i < o.length; i++) o[i] *= METRES
  return o
}
const masks = {
  sea: await mask(sea),
  river: await mask(river, stream, 1),
  park: await mask(strollable),
  campus: await mask(campus),
  hospital: await mask(hospital),
  no: await mask(noHomes),
  rail: await mask([], railway, 1),
  road: await mask([], [...highway, ...main], 1),
}
const far = Object.fromEntries(
  ['sea', 'river', 'park', 'campus', 'hospital', 'rail', 'road'].map((k) => [k, distance(masks[k])]),
)

/* 3. Municipalities: flood from each name up to the boundary lines */
const wall = await mask(
  [],
  of('boundary', (p) => p.admin_level <= 7),
  1.6,
)
const names = new Map()
for (const f of of('place', (p) => /^(city|town)$/.test(p.class) && /[区市町]$/.test(p.name)))
  names.set(f.p.name, f.lines[0][0])
for (const [, n, lat, lng] of readFileSync('apps/web/src/atlas/wards.ts', 'utf8').matchAll(
  /\['(.+?)', ([\d.]+), ([\d.]+)\]/g,
))
  names.set(n, toUnit(+lat, +lng))
const zone = new Int16Array(W * H)
const wards = [{ name: '' }]
for (const [name, [ux, uy]] of names) {
  const sx = Math.floor(ux / CELL),
    sy = Math.floor(uy / CELL)
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue
  let s = sy * W + sx
  while (wall[s] > 60) s++
  if (zone[s]) {
    console.log('same area', name, wards[zone[s]].name)
    continue
  }
  const id = wards.push({ name, x: Math.round(ux), y: Math.round(uy), cells: 0 }) - 1
  const stack = [s]
  zone[s] = id
  while (stack.length) {
    const i = stack.pop(),
      x = i % W
    wards[id].cells++
    for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
      if (j >= 0 && j < zone.length && !zone[j] && wall[j] <= 60) {
        zone[j] = id
        stack.push(j)
      }
  }
}
for (let round = 0; round < 6; round++) {
  const next = zone.slice()
  for (let i = W; i < zone.length - W; i++)
    if (!zone[i] && wall[i] > 60) next[i] = zone[i - 1] || zone[i + 1] || zone[i - W] || zone[i + W]
  zone.set(next)
}
function simplify(line, tol) {
  if (line.length < 3) return line
  const keep = new Uint8Array(line.length),
    stack = [[0, line.length - 1]]
  keep[0] = keep[line.length - 1] = 1
  while (stack.length) {
    const [a, b] = stack.pop(),
      [x, y] = line[a],
      [u, v] = line[b],
      len = Math.hypot(u - x, v - y)
    let best = 0,
      at = -1
    for (let i = a + 1; i < b; i++) {
      const [p, q] = line[i]
      const e = len ? Math.abs((u - x) * (y - q) - (x - p) * (v - y)) / len : Math.hypot(p - x, q - y)
      if (e > best) {
        best = e
        at = i
      }
    }
    if (best > tol) {
      keep[at] = 1
      stack.push([a, at], [at, b])
    }
  }
  return line.filter((_, i) => keep[i])
}
function outline(id) {
  const next = new Map(),
    at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : zone[y * W + x])
  const edge = (x, y, u, v) => {
    const k = y * (W + 1) + x
    ;(next.get(k) ?? next.set(k, []).get(k)).push(v * (W + 1) + u)
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (at(x, y) === id) {
        if (at(x, y - 1) !== id) edge(x, y, x + 1, y)
        if (at(x + 1, y) !== id) edge(x + 1, y, x + 1, y + 1)
        if (at(x, y + 1) !== id) edge(x + 1, y + 1, x, y + 1)
        if (at(x - 1, y) !== id) edge(x, y + 1, x, y)
      }
  const rings = []
  for (const [k, to] of next)
    while (to.length) {
      const ring = [k]
      let n = to.pop()
      while (n !== k) {
        ring.push(n)
        n = next.get(n).pop()
      }
      if (ring.length > 160)
        rings.push(
          simplify(
            [...ring, k].map((q) => [(q % (W + 1)) * CELL, Math.floor(q / (W + 1)) * CELL]),
            CELL * 1.3,
          ),
        )
    }
  return rings
}

/* 4. Pack shapes: base64 VLQ, each point as a step from the last */
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const vlq = (n) => {
  let v = n < 0 ? (-n << 1) | 1 : n << 1,
    s = ''
  do {
    let c = v & 31
    v >>>= 5
    if (v) c |= 32
    s += B[c]
  } while (v)
  return s
}
const pack = (lines) =>
  lines
    .map((l) => {
      let a = 0,
        b = 0
      return l
        .map(([x, y]) => {
          x = Math.round(x / 2)
          y = Math.round(y / 2)
          const s = vlq(x - a) + vlq(y - b)
          a = x
          b = y
          return s
        })
        .join('')
    })
    .join(' ')
/** Tiles overlap a little. Cut every shape to its own tile so nothing is drawn twice. */
const clip = (f, closed) => {
  const [tx, ty] = f.tile,
    box = [(tx - X0) * UNIT, (ty - Y0) * UNIT, (tx - X0 + 1) * UNIT, (ty - Y0 + 1) * UNIT]
  let lines = f.lines
  for (const [ax, edge, keep] of [
    [0, box[0], 1],
    [0, box[2], -1],
    [1, box[1], 1],
    [1, box[3], -1],
  ]) {
    const inside = (q) => (q[ax] - edge) * keep >= 0
    const cut = (p, q) => {
      const t = (edge - p[ax]) / (q[ax] - p[ax])
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    }
    lines = lines.flatMap((l) => {
      if (closed) {
        const out = []
        l.forEach((q, i) => {
          const p = l[(i + l.length - 1) % l.length]
          if (inside(q) !== inside(p)) out.push(cut(p, q))
          if (inside(q)) out.push(q)
        })
        return out.length > 2 ? [out] : []
      }
      const parts = []
      let now = []
      l.forEach((q, i) => {
        const p = l[i - 1]
        if (p && inside(q) !== inside(p)) {
          now.push(cut(p, q))
          if (!inside(q)) {
            parts.push(now)
            now = []
          }
        }
        if (inside(q)) now.push(q)
      })
      if (now.length > 1) parts.push(now)
      return parts
    })
  }
  return lines
}
const fills = (list, tol) =>
  list
    .map((f) =>
      pack(
        clip(f, true)
          .map((l) => simplify(l, tol))
          .filter((l) => l.length > 2 && area(l) * square > 900),
      ),
    )
    .filter(Boolean)
    .join('\n')
function strokes(list, tol, least = 60) {
  const key = ([x, y]) => Math.round(x / 3) + ',' + Math.round(y / 3)
  const open = list.flatMap((f) => clip(f, false)).filter((l) => l.length > 1),
    ends = new Map(),
    done = new Set(),
    out = []
  open.forEach((l, i) => {
    for (const q of [l[0], l.at(-1)]) (ends.get(key(q)) ?? ends.set(key(q), []).get(key(q))).push(i)
  })
  open.forEach((first, i) => {
    if (done.has(i)) return
    done.add(i)
    let line = first.slice()
    for (const _ of [0, 1]) {
      for (;;) {
        const j = ends.get(key(line.at(-1)))?.find((n) => !done.has(n))
        if (j === undefined) break
        done.add(j)
        const l = open[j]
        line = line.concat(key(l[0]) === key(line.at(-1)) ? l.slice(1) : l.slice(0, -1).reverse())
      }
      line.reverse()
    }
    if (
      line.reduce((a, q, n) => a + (n ? Math.hypot(q[0] - line[n - 1][0], q[1] - line[n - 1][1]) : 0), 0) >
      least
    )
      out.push(simplify(line, tol))
  })
  return pack(out)
}
/** Shapes are stored tile by tile, so only what is on screen is drawn. */
const byTile = (list, make) =>
  Array.from({ length: NX * NY }, (_, n) =>
    make(list.filter((f) => f.tile[0] - X0 + (f.tile[1] - Y0) * NX === n)),
  )
const ground = {
  sea: byTile(sea, (l) => fills(l, 3)),
  river: byTile(river, (l) => fills(l, 3)),
  pond: byTile(pond, (l) => fills(l, 3)),
  stream: byTile(stream, (l) => strokes(l, 4)),
  park: byTile(park, (l) => fills(l, 4)),
  campus: byTile(campus, (l) => fills(l, 4)),
  hospital: byTile(hospital, (l) => fills(l, 3)),
  highway: byTile(highway, (l) => strokes(l, 5)),
  main: byTile(main, (l) => strokes(l, 5)),
  middle: byTile(middle, (l) => strokes(l, 5)),
  lane: byTile(lane, (l) => strokes(l, 9, 230)),
}
for (const [k, v] of Object.entries(ground)) console.log(k, Math.round(v.join('').length / 1024) + ' KB')

/* 5. Made-up homes */
const { stops, links } = railNet()
const known = [
  ...readFileSync('apps/web/src/experience/moreHomes.ts', 'utf8').matchAll(
    /^(?:const places = `)?([^|\n]+)\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|(\d+)`?$/gm,
  ),
]
  .map(([, n, r]) => ({ s: stops.find((x) => x.ja === n), rent: +r }))
  .filter((x) => x.s)
assert(known.length > 60)
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 90.4)
const centre = { lat: 35.685, lng: 139.745 }
const local = (p) => {
  const near = known
    .map((k) => ({ rent: k.rent, d: km(k.s, p) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4)
  const w = near.map((n) => 1 / (n.d + 0.4) ** 2)
  const base = near.reduce((a, n, i) => a + n.rent * w[i], 0) / w.reduce((a, b) => a + b, 0)
  // Past the last known station rents keep falling away from the centre.
  return Math.max(38, base - Math.max(0, near[0].d - 2) * 1.6)
}
const cellOf = (lat, lng) => {
  const [x, y] = toUnit(lat, lng)
  const cx = Math.floor(x / CELL),
    cy = Math.floor(y / CELL)
  return cx < 4 || cy < 4 || cx >= W - 4 || cy >= H - 4 ? -1 : cy * W + cx
}
const usable = stops
  .map((s, i) => ({ s, i }))
  .filter(({ s, i }) => links[i].length && cellOf(s.lat, s.lng) >= 0)
  .map((x) => [x, 1 / (1 + (km(x.s, centre) / 11) ** 2) + 0.12])
const faces = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const layouts = [
  ['1R', 17],
  ['1K', 40],
  ['1DK', 9],
  ['1LDK', 16],
  ['2K', 7],
  ['2LDK', 8],
  ['3LDK', 3],
]
const sizes = {
  '1R': [13, 22],
  '1K': [18, 28],
  '1DK': [26, 36],
  '1LDK': [33, 50],
  '2K': [30, 42],
  '2LDK': [48, 66],
  '3LDK': [62, 82],
}
const towers = [toUnit(35.6586, 139.7454), toUnit(35.7101, 139.8107)]
const sees = (m, i, face, reach) => {
  const base = facingAngle(face),
    x = i % W,
    y = Math.floor(i / W)
  for (const turn of [-40, -20, 0, 20, 40]) {
    const a = ((base + turn) * Math.PI) / 180
    for (let r = 1; r * METRES < reach; r++) {
      const u = Math.round(x + Math.sin(a) * r),
        v = Math.round(y - Math.cos(a) * r)
      if (u < 0 || v < 0 || u >= W || v >= H) break
      if (m[v * W + u] > 90) return true
    }
  }
  return false
}
const homes = [],
  taken = new Set(),
  COUNT = 9000
while (homes.length < COUNT) {
  const { s } = pickBy(usable)
  const walk = Math.min(19, 1 + Math.floor(-Math.log(1 - random() * 0.95) * 6.2))
  const angle = random() * 2 * Math.PI,
    dist = ((walk - 0.5) * 80) / 1.3 / 1000
  const lat = s.lat + (Math.cos(angle) * dist) / 111.2,
    lng = s.lng + (Math.sin(angle) * dist) / 90.4
  const i = cellOf(lat, lng)
  if (
    i < 0 ||
    masks.no[i] > 90 ||
    !zone[i] ||
    taken.has(i) ||
    far.sea[i] < 25 ||
    far.river[i] < 15 ||
    far.rail[i] < 12
  )
    continue
  taken.add(i)
  const near = usable
    .map(([u]) => ({ i: u.i, w: Math.max(1, Math.ceil((km(u.s, { lat, lng }) * 1000 * 1.3) / 80)) }))
    .filter((n) => n.w <= 22)
    .sort((a, b) => a.w - b.w)
    .slice(0, 4)
  if (!near.length) continue
  const urban = km({ lat, lng }, centre) < 9,
    onRoad = far.road[i] < 60
  // 0 wood, 1 light steel, 2 heavy steel, 3 reinforced concrete, 4 steel-reinforced concrete
  const build = pickBy([
    [0, onRoad ? 6 : urban ? 22 : 38],
    [1, urban ? 9 : 17],
    [2, 15],
    [3, urban ? 44 : 27],
    [4, onRoad && urban ? 16 : 3],
  ])
  const floors =
    build < 2
      ? 2 + (random() < 0.2 ? 1 : 0)
      : build === 2
        ? 3 + Math.floor(random() * 5)
        : build === 3
          ? 3 + Math.floor(random() ** 1.6 * 13)
          : 8 + Math.floor(random() ** 1.5 * (urban ? 30 : 9))
  const floor = 1 + Math.floor(random() * floors)
  const layout = pickBy(layouts),
    [lo, hi] = sizes[layout]
  const sqm = Math.round((lo + random() * (hi - lo)) * 10) / 10
  const built = Math.round(2026 - random() ** 1.25 * 46)
  const face = pickBy([
    ['S', 28],
    ['SE', 17],
    ['SW', 16],
    ['E', 13],
    ['W', 12],
    ['N', 5],
    ['NE', 5],
    ['NW', 4],
  ])
  const [ux, uy] = toUnit(lat, lng)
  let views = 0
  if (floor >= 4 && sees(masks.sea, i, face, Math.min(2600, 200 + floor * 140))) views |= 1
  if (floor >= 2 && sees(masks.river, i, face, Math.min(450, 70 + floor * 36))) views |= 2
  if (floor >= 2 && sees(masks.park, i, face, Math.min(300, 45 + floor * 26))) views |= 4
  towers.forEach(([tx, ty], n) => {
    const m = (Math.hypot(tx - ux, ty - uy) / CELL) * METRES
    const a = ((Math.atan2(tx - ux, uy - ty) * 180) / Math.PI + 360) % 360,
      gap = Math.abs(((a - facingAngle(face) + 540) % 360) - 180)
    if (floor >= 7 && gap < 48 && m < floor * (n ? 620 : 420)) views |= 8 << n
  })
  if (floor >= 11 && (face === 'W' || face === 'SW')) views |= 32
  const years = 2026 - built
  const rent =
    Math.round(
      (local({ lat, lng }) *
        (0.45 + (0.55 * sqm) / 20) *
        (layout.includes('LDK') ? 0.9 : 1) *
        [0.86, 0.9, 0.98, 1.06, 1.12][build] *
        (1.13 - Math.min(38, years) * 0.0083) *
        (1 + Math.min(20, floor - 1) * 0.008) *
        (views & 9 ? 1.08 : 1) *
        (views & 6 ? 1.03 : 1) -
        near[0].w * 0.45) *
        (0.93 + random() * 0.14),
    ) * 1000
  const lift = floors >= 5 || (floors >= 3 && random() < 0.35)
  const chance = (p) => random() < p
  const extras = [
    chance(sqm < 17 ? 0.35 : 0.9),
    chance(0.52),
    chance(0.17),
    lift,
    chance(0.62),
    chance(build > 2 ? 0.6 : 0.2),
    chance(0.4),
    chance(0.22),
    chance(0.3),
    chance(near[0].w < 9 ? 0.72 : 0.4),
    chance(near[0].w < 9 ? 0.6 : 0.33),
    chance(0.3),
  ].reduce((a, on, n) => a | (on ? 1 << n : 0), 0)
  homes.push([
    Math.round(ux / 2),
    Math.round(uy / 2),
    zone[i],
    rent / 1000,
    pickBy([
      [0, 8],
      [2, 10],
      [3, 24],
      [5, 28],
      [8, 18],
      [10, 12],
    ]),
    layouts.findIndex(([l]) => l === layout),
    Math.round(sqm * 10),
    build,
    built - 1980,
    floor,
    floors,
    faces.indexOf(face),
    views,
    extras,
    ...['sea', 'river', 'park', 'campus', 'hospital', 'rail', 'road'].map((k) =>
      Math.min(250, Math.round(far[k][i] / 10)),
    ),
    near.length,
    ...near.flatMap((n) => [n.i, n.w]),
  ])
}
homes.sort((a, b) => a[1] - b[1] || a[0] - b[0])
const used = [...new Set(homes.map((h) => h[2]))].sort((a, b) => a - b)
const areas = used.map((id) => ({
  name: wards[id].name,
  x: Math.round(wards[id].x / 2),
  y: Math.round(wards[id].y / 2),
  shape: pack(outline(id)),
}))
for (const h of homes) h[2] = used.indexOf(h[2])
const views = [1, 2, 4, 8, 16, 32].map((b) => homes.filter((h) => h[12] & b).length)
console.log(
  homes.length,
  'homes',
  areas.length,
  'areas',
  'views sea/river/park/tower/skytree/fuji',
  views.join('/'),
)
const sorted = homes.map((h) => h[3] + h[4]).sort((a, b) => a - b)
console.log(
  'monthly k: ',
  [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => sorted[Math.floor(q * sorted.length)]).join(' '),
)
const note = '// Generated by scripts/city/build.mjs. Do not edit by hand.\n'
writeFileSync(
  'apps/web/src/city/ground.data.ts',
  note +
    '// Shapes © OpenStreetMap contributors (ODbL), via OpenMapTiles and OpenFreeMap.\nexport const ground = ' +
    JSON.stringify(ground) +
    '\nexport const areas = ' +
    JSON.stringify(areas) +
    '\n',
)
writeFileSync(
  'packages/shared/src/homes.data.ts',
  note +
    '// Every home is made up. Distances and views are measured on the real map.\nexport const homes = ' +
    JSON.stringify(homes.map((h) => h.map(vlq).join('')).join(' ')) +
    '\n',
)
