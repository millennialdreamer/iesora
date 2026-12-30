import { siteAsset } from '../sitePaths'
import L from 'leaflet'
// The hosted demo includes independent, pre-rendered OpenStreetMap cartography.
// It stays underneath the detailed raster layer, including when individual PNGs fail.
const attribution =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'
export function campusBasemap(map: L.Map, detail: L.TileLayer, paint: (ready: boolean) => void) {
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
    const image = L.imageOverlay(siteAsset('/maps/' + key + '.webp'), bounds, {
      pane: 'campus-base',
      className: 'am-local-map',
      zIndex: z,
      interactive: false,
      alt: '',
    })
    return { z, bounds, image, ready: false, failed: false }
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
    for (const piece of pieces) {
      if (focused.includes(piece)) {
        if (!map.hasLayer(piece.image)) piece.image.addTo(map)
      } else if (map.hasLayer(piece.image)) piece.image.remove()
    }
    const remote = !covered || z > 16 || !focused.length
    if (remote && !map.hasLayer(detail)) detail.addTo(map)
    else if (!remote && map.hasLayer(detail)) detail.remove()
    paint(focused.some((p) => p.ready))
  }
  for (const p of pieces) {
    p.image.on('load', () => {
      p.ready = true
      if (map.hasLayer(p.image)) paint(true)
    })
    p.image.on('error', () => {
      p.failed = true
      update()
    })
  }
  map.on('moveend zoomend', update)
  update()
}
