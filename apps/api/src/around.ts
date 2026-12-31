import { existsSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { placeKinds, type Around, type FloodBand, type NearPlace } from '@iesora/shared'

type Row = [kind: number, lat: number, lng: number, name: string, allDay?: 1]
let rows: Row[] | undefined
// Source runs from src/, the build from dist/src/.
const file = ['../data/around.json', '../../data/around.json']
  .map((p) => new URL(p, import.meta.url))
  .find((p) => existsSync(p))
const load = () => (rows ??= file ? (JSON.parse(readFileSync(file, 'utf8')) as Row[]) : [])
const LIMIT = 20 // minutes on foot
/** Up to three of each kind, nearest first. Walking is straight distance ×1.3 at 80 m a minute. */
export function placesNear(lat: number, lng: number): NearPlace[] {
  const span = 1300 // 0.013°, about 1.4 km
  const y = Math.round(lat * 1e5),
    x = Math.round(lng * 1e5),
    k = Math.cos((lat * Math.PI) / 180) * 1.1132
  const near = load().flatMap((r) => {
    if (Math.abs(r[1] - y) > span || Math.abs(r[2] - x) > span * 1.25) return []
    const walkMin = Math.max(1, Math.ceil((Math.hypot((r[1] - y) * 1.1132, (r[2] - x) * k) * 1.3) / 80))
    return walkMin <= LIMIT ? [{ r, walkMin }] : []
  })
  near.sort((a, b) => a.walkMin - b.walkMin)
  return placeKinds.flatMap((kind, i) =>
    near
      .filter(({ r }) => r[0] === i)
      .slice(0, kind === 'convenience' ? 6 : 3)
      .map(({ r, walkMin }) => ({
        kind,
        name: r[3],
        lat: r[1] / 1e5,
        lng: r[2] / 1e5,
        walkMin,
        ...(r[4] ? { allDay: true } : {}),
      })),
  )
}
// Colours used by the official "maximum assumed flood depth" tiles, shallow to deep.
const colours: [FloodBand, number, number, number][] = [
  [1, 247, 245, 169],
  [1, 248, 225, 166],
  [2, 255, 216, 192],
  [3, 255, 183, 183],
  [4, 255, 145, 145],
  [5, 242, 133, 201],
  [6, 220, 122, 220],
]
export function bandOf(r: number, g: number, b: number, a: number): FloodBand {
  if (a < 40) return 0
  let best: FloodBand = 0,
    gap = 60
  for (const [band, x, y, z] of colours) {
    const d = Math.hypot(r - x, g - y, b - z)
    if (d < gap) [best, gap] = [band, d]
  }
  return best
}
const Z = 16
const tiles = new Map<string, Promise<Buffer | null | undefined>>()
/** null means the official map has nothing here, undefined means it could not be reached. */
function tile(x: number, y: number) {
  const key = x + '/' + y
  let job = tiles.get(key)
  if (!job) {
    job = (async () => {
      try {
        const res = await fetch(
          `https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/${Z}/${key}.png`,
          { signal: AbortSignal.timeout(4000) },
        )
        if (res.status === 404) return null
        if (!res.ok) throw Error(String(res.status))
        return await sharp(Buffer.from(await res.arrayBuffer()))
          .ensureAlpha()
          .raw()
          .toBuffer()
      } catch {
        tiles.delete(key)
        return undefined
      }
    })()
    tiles.set(key, job)
    if (tiles.size > 500) tiles.delete(tiles.keys().next().value!)
  }
  return job
}
export async function floodAt(lat: number, lng: number): Promise<FloodBand | undefined> {
  const n = 2 ** Z,
    rad = (lat * Math.PI) / 180
  const fx = ((lng + 180) / 360) * n,
    fy = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n
  const image = await tile(Math.floor(fx), Math.floor(fy))
  if (image === undefined) return undefined
  if (image === null) return 0
  const px = Math.floor((fx % 1) * 256),
    py = Math.floor((fy % 1) * 256)
  // The worst pixel within about 6 m, so a building outline does not hide the water around it.
  let worst: FloodBand = 0
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const i = (Math.min(255, Math.max(0, py + dy)) * 256 + Math.min(255, Math.max(0, px + dx))) * 4
      worst = Math.max(worst, bandOf(image[i]!, image[i + 1]!, image[i + 2]!, image[i + 3]!)) as FloodBand
    }
  return worst
}
export async function around(lat: number, lng: number): Promise<Around> {
  return { places: placesNear(lat, lng), flood: await floodAt(lat, lng) }
}
