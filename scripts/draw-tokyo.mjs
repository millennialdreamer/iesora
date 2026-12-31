// Reproducible local cartography from OpenFreeMap's public OpenMapTiles vector data.
// Use only the regional .pbf files, never cache tile.openstreetmap.org raster images.
import { readdirSync, readFileSync, mkdirSync, existsSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { VectorTile } from './maps/node_modules/@mapbox/vector-tile/index.js'
import Pbf from './maps/node_modules/pbf/index.js'
import sharp from 'sharp'
// The picture holds masks, not colours: red is water, green is parks, blue is roads and names.
// src/looks/look.tsx turns them into the colours of each appearance.
const root = resolve('scripts/maps/data'),
  check = process.argv.includes('--check')
const shipped = resolve('apps/web/experience/maps'),
  out = check ? resolve('.local/map-check') : shipped
const manifest = JSON.parse(readFileSync(resolve(root, 'sha256.json'), 'utf8'))
const sources = readdirSync(root)
  .filter((n) => /^(11|12|13)-\d+-\d+\.pbf$/.test(n))
  .sort()
assert.deepEqual(sources, Object.keys(manifest).sort(), 'Map inputs differ from the checked manifest')
for (const f of sources)
  assert.equal(
    createHash('sha256')
      .update(readFileSync(resolve(root, f)))
      .digest('hex'),
    manifest[f],
    f,
  )
if (check)
  assert.deepEqual(
    readdirSync(shipped)
      .filter((n) => n.endsWith('.webp'))
      .sort(),
    sources.map((n) => n.replace('.pbf', '.webp')),
  )
mkdirSync(out, { recursive: true })
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const clean = (s) =>
  typeof s === 'string' &&
  s.length <= 11 &&
  /^[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー・\w ]+$/u.test(s)
const draw = async (name) => {
  const [z] = name.split('-').map(Number)
  const file = resolve(out, name.replace('.pbf', '.webp'))
  if (!check && existsSync(file) && !process.argv.includes('--refresh')) return
  let data = readFileSync(resolve(root, name))
  if (data[0] === 31) data = gunzipSync(data)
  const { layers } = new VectorTile(new Pbf(data))
  const scale = 2 ** (z - 12),
    W = z === 11 ? 1280 : z === 12 ? 2048 : 1536
  const lines = {},
    labels = [],
    placed = []
  for (const layer of [
    'landuse',
    'park',
    'landcover',
    'water',
    'waterway',
    'transportation',
    'transportation_name',
    'place',
  ]) {
    const l = layers[layer]
    if (!l) continue
    for (let n = 0; n < l.length; n++) {
      const f = l.feature(n),
        c = f.properties.class,
        g = f.loadGeometry()
      const pt = (p) => [Math.round((p.x * 4096) / f.extent), Math.round((p.y * 4096) / f.extent)]
      if (layer === 'place' || layer === 'transportation_name') {
        if (z !== 12) continue
        const name = f.properties['name:ja'] || f.properties.name
        if (!clean(name) || !g[0]?.length) continue
        const path = g[0],
          middle = Math.floor(path.length / 2)
        let angle = 0
        if (layer === 'transportation_name') {
          if (
            !['trunk', 'primary', 'secondary', 'tertiary'].includes(c) ||
            !/[通街道筋線路]り?$/.test(name)
          )
            continue
          const [x0, y0] = pt(path[0]),
            [x1, y1] = pt(path.at(-1))
          if (Math.hypot(x1 - x0, y1 - y0) < 340) continue
          angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI
          if (angle > 90) angle -= 180
          if (angle < -90) angle += 180
        } else if (!['suburb', 'city', 'quarter', 'neighbourhood'].includes(c)) continue
        const [x, y] = pt(path[middle])
        if (
          x < 180 ||
          y < 100 ||
          x > 3916 ||
          y > 3996 ||
          placed.some((p) => Math.hypot(x - p.x, y - p.y) < (name === p.name ? 800 : 295))
        )
          continue
        placed.push({ x, y, name })
        labels.push(
          `<text transform="translate(${x} ${y}) rotate(${angle})" font-size="${layer === 'place' ? 31 : 23}" stroke="#000" stroke-opacity=".8" stroke-width="5" paint-order="stroke" fill="${layer === 'place' ? '#00f' : '#0000b4'}" text-anchor="middle">${esc(name)}</text>`,
        )
        continue
      }
      let type = ''
      if (layer === 'transportation')
        type = ['motorway', 'trunk', 'primary'].includes(c)
          ? 'major'
          : ['secondary', 'tertiary'].includes(c)
            ? 'main'
            : ['rail', 'transit'].includes(c)
              ? 'rail'
              : c === 'minor'
                ? 'street'
                : c === 'service'
                  ? 'lane'
                  : ''
      else if (layer === 'waterway') type = 'river'
      else if (layer === 'water') type = 'water'
      else if (
        layer === 'landcover' ||
        layer === 'park' ||
        ['park', 'wood', 'grass', 'forest', 'cemetery', 'garden', 'pitch'].includes(c)
      )
        type = 'park'
      else if (['university', 'college', 'school', 'stadium'].includes(c)) type = 'campus'
      else if (['commercial', 'retail', 'industrial'].includes(c)) type = 'commercial'
      if (!type) continue
      for (const ring of g) {
        if (ring.length < 2) continue
        const d = 'M' + ring.map((p) => pt(p).join(',')).join(' ') + (f.type === 3 ? 'Z' : '')
        lines[type] = (lines[type] || '') + d
      }
    }
  }
  const fill = (key, color) =>
    lines[key] ? `<path fill="${color}" fill-rule="evenodd" d="${lines[key]}"/>` : ''
  const stroke = (key, color, width, more = '') =>
    lines[key]
      ? `<path fill="none" stroke="${color}" stroke-width="${width * scale}" d="${lines[key]}" ${more}/>`
      : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 4096 4096" stroke-linecap="round" stroke-linejoin="round">
 <rect width="4096" height="4096" fill="#000"/>${fill('park', '#0f0')}
 ${fill('water', '#f00')}${stroke('river', '#f00', 9)}
 ${stroke('lane', '#00001c', 2.4)}${stroke('street', '#00002c', 3.4)}
 ${stroke('main', '#000046', 6)}${stroke('major', '#00005c', 8.5)}
 <g font-family="Hiragino Sans, Noto Sans CJK JP, sans-serif">${labels.join('')}</g></svg>`
  // Eight steps per mask keep edges smooth enough and the file a third of the size.
  const { data: pixels, info: raw } = await sharp(Buffer.from(svg))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (let i = 0; i < pixels.length; i++)
    pixels[i] = Math.round(Math.round((pixels[i] * 7) / 255) * (255 / 7))
  const info = await sharp(pixels, { raw: { width: raw.width, height: raw.height, channels: 3 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(file)
  if (check) {
    const ref = await sharp(resolve(shipped, name.replace('.pbf', '.webp'))).metadata()
    assert.equal(ref.format, 'webp')
    assert.equal(info.width, ref.width)
    assert.equal(info.height, ref.height)
    assert(info.size > 1000)
  }
  console.log(name, info.size, labels.length + ' labels')
}
const queue = [...sources]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) await draw(queue.shift())
  }),
)
