// Shops, hospitals and police boxes around Tokyo, from OpenStreetMap (ODbL).
// node scripts/around/build.mjs <folder with shop.json and care.json>
// The two files are Overpass answers for bbox 35.50,139.35,35.83,139.93, see QUERIES.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
export const QUERIES = {
  shop: 'nwr["shop"~"^(supermarket|convenience|laundry|chemist)$"];nwr["amenity"="pharmacy"];',
  care: 'nwr["amenity"~"^(hospital|police)$"];',
}
const dir = process.argv[2]
if (!dir) throw Error('Pass the folder with shop.json and care.json')
const kinds = { convenience: 0, supermarket: 1, chemist: 2, pharmacy: 2, laundry: 3, hospital: 4, police: 5 }
const seen = new Set(),
  rows = []
for (const file of Object.keys(QUERIES))
  for (const e of JSON.parse(readFileSync(path.join(dir, file + '.json'), 'utf8')).elements) {
    const t = e.tags ?? {},
      kind = kinds[t.shop] ?? kinds[t.amenity],
      at = e.center ?? e
    if (kind === undefined || !at.lat || t['disused:shop'] || t.abandoned) continue
    const name = (t['name:ja'] ?? t.name ?? t.brand ?? '').slice(0, 40)
    const lat = Math.round(at.lat * 1e5),
      lng = Math.round(at.lon * 1e5)
    const key = [kind, Math.round(lat / 12), Math.round(lng / 12), name].join()
    if (seen.has(key)) continue
    seen.add(key)
    rows.push([kind, lat, lng, name, ...(t.opening_hours === '24/7' ? [1] : [])])
  }
rows.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0])
writeFileSync(
  new URL('../../apps/api/data/around.json', import.meta.url),
  '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n',
)
console.log(rows.length + ' places')
