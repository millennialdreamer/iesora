import { siteAsset } from '../sitePaths'

declare global {
  interface Window {
    /** Present in the signed app's local, read-only renderer. */
    iesoraMapTiles?: Readonly<Record<string, string>>
  }
}
import L from 'leaflet'
import { railNet, lineColor } from '@iesora/shared'
import type { MapInk } from '../looks/look'
// The hosted demo includes independent, pre-rendered OpenStreetMap cartography.
// It stays underneath the detailed raster layer, including when individual PNGs fail.
const attribution =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'
const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
/** The pictures are masks: red is water, green is parks, blue is roads and names. */
const palette = (ink: MapInk) => {
  const out = new Uint32Array(4096)
  for (let n = 0; n < 4096; n++) {
    const [r, g, b] = [0, 1, 2].map((i) => {
      const land = part(ink.land, i)
      const v =
        land +
        ((n >> 8) * (part(ink.water, i) - land) +
          ((n >> 4) & 15) * (part(ink.park, i) - land) +
          (n & 15) * (part(ink.ink, i) - land)) /
          15
      return Math.max(0, Math.min(255, Math.round(v)))
    }) as [number, number, number]
    out[n] = (255 << 24) | (b << 16) | (g << 8) | r
  }
  return out
}
const colour = (canvas: HTMLCanvasElement, mask: HTMLImageElement, ink: MapInk, size: number) => {
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen) return
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(mask, 0, 0, size, size)
  const data = pen.getImageData(0, 0, canvas.width, canvas.height)
  const dots = new Uint32Array(data.data.buffer),
    to = palette(ink)
  const step = (v: number) => Math.round((v & 255) / 17)
  for (let i = 0; i < dots.length; i++) {
    const v = dots[i]!
    dots[i] = to[(step(v) << 8) | (step(v >> 8) << 4) | step(v >> 16)]!
  }
  pen.putImageData(data, 0, 0)
}
export function campusBasemap(
  map: L.Map,
  detail: L.TileLayer,
  first: MapInk,
  paint: (ready: boolean) => void,
) {
  let ink = first
  const files = import.meta.env.IESORA_CARTOGRAPHY as unknown as string[] | undefined
  if (!files?.length) {
    detail.addTo(map)
    return
  }
  const pane = map.createPane('campus-base')
  pane.style.zIndex = '170'
  pane.style.pointerEvents = 'none'
  map.attributionControl.addAttribution(attribution)
  const pieces = files.map((key) => {
    const [z, x, y] = key.split('-').map(Number) as [number, number, number]
    const bounds = L.latLngBounds(
      map.unproject([256 * x, 256 * y], z),
      map.unproject([256 * (x + 1), 256 * (y + 1)], z),
    )
    const canvas = document.createElement('canvas')
    // An overlay takes any element. A canvas gives exact colours on every screen, where a filter does not.
    const image = L.svgOverlay(canvas as unknown as SVGElement, bounds, {
      pane: 'campus-base',
      className: 'am-local-map',
      zIndex: z,
      interactive: false,
    })
    const mask = new Image()
    mask.decoding = 'async'
    return {
      key,
      z,
      bounds,
      image,
      canvas,
      mask,
      ready: false,
      failed: false,
      drawn: undefined as MapInk | undefined,
    }
  })
  const inRegion = (point: L.LatLng) =>
    pieces.some((p) => !p.failed && p.z === 11 && p.bounds.contains(point))
  const update = () => {
    const bounds = map.getBounds(),
      z = map.getZoom()
    const covered = [
      bounds.getSouthWest(),
      bounds.getSouthEast(),
      bounds.getNorthEast(),
      bounds.getNorthWest(),
      bounds.getCenter(),
    ].every(inRegion)
    const visible = pieces.filter(
      (p) => !p.failed && p.bounds.intersects(bounds) && (p.z === 11 || z >= (p.z === 12 ? 12 : 15.75)),
    )
    const focused = visible.filter((p) => !visible.some((q) => q.z > p.z && q.bounds.contains(bounds)))
    // Drawn near the size it is seen at, so small streets stay lines and not specks.
    const seen = (p: { z: number }) =>
      Math.min(
        2048,
        2 ** Math.ceil(Math.log2(256 * 2 ** (z - p.z) * Math.min(devicePixelRatio || 1, 2)) - 0.2),
      )
    for (const piece of pieces) {
      if (focused.includes(piece)) {
        if (!map.hasLayer(piece.image)) piece.image.addTo(map)
        if (!piece.mask.src)
          piece.mask.src = window.iesoraMapTiles?.[piece.key] ?? siteAsset('/maps/' + piece.key + '.webp')
        else if (piece.ready && (piece.drawn !== ink || piece.canvas.width !== seen(piece))) {
          colour(piece.canvas, piece.mask, ink, seen(piece))
          piece.drawn = ink
        }
      } else if (map.hasLayer(piece.image)) {
        piece.image.remove()
        piece.canvas.width = 0
        piece.drawn = undefined
      }
    }
    const remote = !covered || z > 16 || !focused.length
    if (remote && !map.hasLayer(detail)) detail.addTo(map)
    else if (!remote && map.hasLayer(detail)) detail.remove()
    paint(focused.some((p) => p.ready))
  }
  for (const p of pieces) {
    p.mask.onload = () => {
      p.ready = true
      update()
    }
    p.mask.onerror = () => {
      p.failed = true
      update()
    }
  }
  map.on('moveend zoomend', update)
  update()
  return (next: MapInk) => {
    ink = next
    update()
  }
}

/** Train lines in their own colours. Straight between stations, so they step aside once streets are readable. */
export function railLayer(map: L.Map, ink: MapInk) {
  // Lines are decoration: without a canvas to draw on, the map works as before.
  if (!document.createElement('canvas').getContext('2d')) return
  const pane = map.getPane('rail') ?? map.createPane('rail')
  pane.style.zIndex = '200'
  pane.style.pointerEvents = 'none'
  const renderer = L.canvas({ pane: 'rail', padding: 0.3 })
  const { stops, lines, links } = railNet()
  const paths = lines.map((): [number, number][][] => [])
  links.forEach((all, a) => {
    for (const { to, line } of all)
      if (a < to)
        paths[line]!.push([
          [stops[a]!.lat, stops[a]!.lng],
          [stops[to]!.lat, stops[to]!.lng],
        ])
  })
  const group = L.layerGroup(
    paths.map((path, i) =>
      L.polyline(path, {
        pane: 'rail',
        renderer,
        interactive: false,
        color: ink.mono ?? lineColor(lines[i]!),
        weight: ink.rail,
        opacity: ink.mono ? 0.8 : ink.rail > 3 ? 0.85 : 0.6,
        lineCap: 'round',
        smoothFactor: 0.5,
      }),
    ),
  )
  const update = () => {
    const show = map.getZoom() < 15
    if (show !== map.hasLayer(group)) {
      if (show) group.addTo(map)
      else group.remove()
    }
  }
  map.on('zoomend', update)
  update()
  return () => {
    map.off('zoomend', update)
    if (map.hasLayer(group)) group.remove()
    if (map.hasLayer(renderer)) renderer.remove()
  }
}
