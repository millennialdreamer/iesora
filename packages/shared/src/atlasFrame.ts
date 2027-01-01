import { z } from 'zod'
import type { Spotlight } from './spotlight.js'
import { localized, type Lang, type Property, type School, type Station } from './domain.js'
import { looks, type Look } from './device.js'
import { placeKinds, type NearPlace } from './around.js'
import { knownInitial, type AtlasBudget } from './atlasBudget.js'

// This wire format is intentionally public-only. Never post a Property, credentials or an API URL.
const lat = z.number().finite().min(-85).max(85)
const lng = z.number().finite().min(-180).max(180)
const point = z.object({ id: z.string().min(1).max(100), lat, lng, name: z.string().max(256) })
const position = z.object({ lat, lng })
const camera = position.extend({ zoom: z.number().finite().min(5).max(19) })
export type MapCamera = z.infer<typeof camera>
const amount = z.number().int().nonnegative().safe()
export const atlasBox = z
  .object({ north: lat, south: lat, west: lng, east: lng })
  .refine((b) => b.west < b.east && b.south < b.north)
const mode = z.enum(['monthly', 'initial'])
export const atlasFrame = z.object({
  type: z.literal('iesora.map/1'),
  revision: z.number().int().positive().safe().optional(),
  detail: z.boolean().optional(),
  explore: z.boolean().optional(),
  keepAll: z.boolean().optional(),
  monthlyMax: z.number().positive().optional(),
  camera: camera.optional(),
  route: z.array(position).max(80).optional(),
  pins: z.array(point).max(23).optional(),
  spotlight: z.string().max(256).optional(),
  lang: z.enum(['zh', 'ja', 'en']),
  mode,
  expanded: z.boolean(),
  selected: z.string().optional(),
  school: point.optional(),
  station: point.optional(),
  homes: z
    .array(
      point.extend({
        badge: z.string().max(32).optional(),
        monthly: amount,
        initial: amount.optional(),
        minutes: z.number().int().nonnegative().optional(),
        /** Present when the quickest way is by train. */
        changes: z.number().int().nonnegative().optional(),
        seen: z.boolean().optional(),
        saved: z.boolean().optional(),
        fresh: z.boolean().optional(),
      }),
    )
    .max(10000),
  stations: z.array(point).max(4000),
  initialMax: amount.optional(),
  bounds: atlasBox.optional(),
  poly: z.array(z.object({ lat, lng })).max(60).optional(),
  dark: z.boolean().optional(),
  /** The app's appearance, so its map matches the page around it. */
  look: z.enum(looks).optional(),
  /** Shops and services around the selected home. Present only while that layer is on. */
  places: z
    .array(
      z.object({ kind: z.enum(placeKinds), name: z.string().max(80), lat, lng, walkMin: z.number().int() }),
    )
    .max(60)
    .optional(),
})
export type AtlasFrame = z.infer<typeof atlasFrame>
export type MapPoint = AtlasFrame['stations'][number]
export type AtlasBounds = z.infer<typeof atlasBox>
/** The first page opens on the inner wards, where most homes are. The suburbs are one drag away. */
export const innerTokyo: AtlasBounds = { south: 35.638, west: 139.655, north: 35.748, east: 139.787 }
export const atlasEvent = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ready'), partial: z.literal(true).optional() }),
  position.extend({ action: z.literal('pin') }),
  camera.extend({ action: z.literal('camera') }),
  z.object({ action: z.literal('select'), id: z.string() }),
  z.object({ action: z.literal('mode'), mode }),
  z.object({ action: z.literal('custom'), camera: camera.optional() }),
  z.object({ action: z.literal('expand') }),
  z.object({ action: z.literal('places'), on: z.boolean() }),
  z.object({ action: z.literal('area'), bounds: atlasBox.optional() }),
  z.object({ action: z.literal('draw'), poly: z.array(z.object({ lat, lng })).min(3).max(60).optional() }),
])
export type AtlasEvent = z.infer<typeof atlasEvent>
export type AtlasModel = {
  explore?: boolean
  spotlight?: Spotlight
  keepAll?: boolean
  camera?: MapCamera
  monthlyMax?: number
  route?: AtlasFrame['route']
  pins?: AtlasFrame['pins']
  detail?: boolean
  properties: Property[]
  school?: Pick<School, 'id' | 'lat' | 'lng' | 'nameJa'> & Partial<School>
  station?: Station
  selected?: string
  budget: AtlasBudget
  mode: AtlasFrame['mode']
  expanded: boolean
  seen?: ReadonlySet<string>
  saved?: ReadonlySet<string>
  poly?: { lat: number; lng: number }[]
  dark?: boolean
  look?: Look
  places?: NearPlace[]
}
export type AtlasActions = {
  onCustom?: (camera?: MapCamera) => void
  onPin?: (p: { lat: number; lng: number }) => void
  onCamera?: (camera: MapCamera) => void
  onSelect: (id: string) => void
  onMode: (mode: AtlasFrame['mode']) => void
  onExpand: () => void
  onArea: (bounds: AtlasBudget['bounds']) => void
  onPlaces?: (on: boolean) => void
  onDraw?: (poly?: { lat: number; lng: number }[]) => void
}
export function makeFrame(model: AtlasModel, lang: Lang): AtlasFrame {
  const point = (s: { id: string; lat: number; lng: number; nameJa: string; nameZh?: string }) => ({
    id: s.id,
    lat: s.lat,
    lng: s.lng,
    name: s.nameZh ? localized(s as Station, lang) : s.nameJa,
  })
  const stations = new Map<string, MapPoint>()
  for (const p of model.properties)
    for (const { station } of p.stations) {
      if (station && station.id !== model.station?.id && !stations.has(station.id))
        stations.set(station.id, point(station))
    }
  return {
    type: 'iesora.map/1',
    detail: model.detail,
    explore: model.explore,
    spotlight: model.spotlight?.title,
    keepAll: model.keepAll,
    camera: model.camera,
    pins: model.pins,
    route: model.route,
    monthlyMax: model.monthlyMax,
    lang,
    mode: model.spotlight?.cost ?? model.mode,
    expanded: model.expanded,
    selected: model.selected,
    initialMax: model.budget.initialMax,
    bounds: model.budget.bounds,
    poly: model.poly,
    dark: model.dark || undefined,
    look: model.look,
    places: model.places?.map(({ kind, name, lat, lng, walkMin }) => ({ kind, name, lat, lng, walkMin })),
    school: model.school && point(model.school),
    station: model.station && point(model.station),
    stations: [...stations.values()],
    homes: model.properties.map((p) => ({
      id: p.id,
      name: p.title,
      lat: p.lat,
      lng: p.lng,
      monthly: p.monthly,
      badge: model.spotlight?.badge(p),
      initial: knownInitial(p),
      minutes: model.school ? (p.trip?.minutes ?? p.commute?.walkMin) : undefined,
      changes: model.school ? p.trip?.rail?.transfers : undefined,
      seen: model.seen?.has(p.id) || undefined,
      saved: model.saved?.has(p.id) || undefined,
      fresh: Date.now() - Date.parse(p.publishedAt ?? p.createdAt) < 4 * 86400000 || undefined,
    })),
  }
}
export function readAtlasMessage(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}
// Only map state is allowed on this fast path. A revision ties a small update to its last full snapshot.
const mapChange = atlasFrame
  .pick({ mode: true, selected: true, camera: true, route: true })
  .extend({
    type: z.literal('iesora.map/change/1'),
    revision: z.number().int().positive().safe(),
  })
  .strict()
export function mapChangeText(frame: AtlasFrame, revision: number) {
  const { mode, camera, selected, route } = frame
  return JSON.stringify({ type: 'iesora.map/change/1', revision, mode, selected, camera, route })
}
export function decodeMapInput(input: unknown, previous?: AtlasFrame): AtlasFrame | undefined {
  const value = readAtlasMessage(input)
  if (!value || typeof value !== 'object' || !('type' in value)) return
  if (value.type === 'iesora.map/change/1') {
    const parsed = mapChange.safeParse(value)
    if (!previous || !parsed.success || previous.revision !== parsed.data.revision) return
    const { mode, selected, camera, route } = parsed.data
    if (selected && !previous.homes.some((p) => p.id === selected)) return
    return { ...previous, mode, selected, camera, route }
  }
  const parsed = atlasFrame.safeParse(value)
  return parsed.success ? parsed.data : undefined
}
export function deliverAtlasEvent(msg: AtlasEvent, target: AtlasActions, frame: AtlasFrame) {
  switch (msg.action) {
    case 'custom':
      if (frame.explore) target.onCustom?.(msg.camera)
      break
    case 'pin':
      target.onPin?.({ lat: msg.lat, lng: msg.lng })
      break
    case 'camera':
      target.onCamera?.({ lat: msg.lat, lng: msg.lng, zoom: msg.zoom })
      break
    case 'select':
      if (frame.homes.some((p) => p.id === msg.id)) target.onSelect(msg.id)
      break
    case 'mode':
      target.onMode(msg.mode)
      break
    case 'area':
      target.onArea(msg.bounds)
      break
    case 'draw':
      target.onDraw?.(msg.poly)
      break
    case 'places':
      target.onPlaces?.(msg.on)
      break
    case 'expand':
      target.onExpand()
      break
  }
}
