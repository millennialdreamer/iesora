import type L from 'leaflet'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@maplibre/maplibre-gl-leaflet'
import * as Leaflet from 'leaflet'
import type { MapInk } from '../looks/look'
import type { Map as GlMap, StyleSpecification } from 'maplibre-gl'

type Look = { ink: MapInk; dark: boolean; lang: string }
type Layer = StyleSpecification['layers'][number]
const source = import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/positron'
export const credit =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'

/** Mix two colours; the map needs only a few and the rest follow. */
const mix = (a: string, b: string, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
const palette = ({ land, water, park, ink }: MapInk) => {
  // One appearance has a dark map by day as well.
  const dark = parseInt(land.slice(3, 5), 16) < 110
  const road = dark ? mix(land, ink, 0.2) : mix(land, '#ffffff', 0.85)
  return {
    land,
    town: mix(land, ink, 0.04),
    green: park,
    water,
    building: mix(land, ink, 0.1),
    edge: mix(land, ink, 0.18),
    minor: road,
    major: dark ? mix(land, ink, 0.32) : '#ffffff',
    casing: mix(land, ink, dark ? 0 : 0.2),
    rail: mix(land, ink, 0.45),
    gap: land,
    text: ink,
    place: dark ? mix(ink, '#ffffff', 0.45) : mix(ink, '#101820', 0.5),
    halo: land,
  }
}
/** A quiet street map: prices stay the loudest thing on it. Names follow the signs people see in Japan. */
export function quiet(style: StyleSpecification, { ink, lang }: Look): StyleSpecification {
  const c = palette(ink)
  const name = (lang === 'en'
    ? ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]
    : ['coalesce', ['get', 'name:ja'], ['get', 'name']]) as unknown as string
  const paint = (x: Layer, key: string, value: unknown) => {
    x.paint = { ...x.paint, [key]: value } as never
  }
  const layers = structuredClone(style.layers).filter(
    (x) => !/shield|highway-name-(path|minor)|subtle|_transit|waterway_line_label/.test(x.id),
  )
  for (const x of layers) {
    const id = x.id
    if (id === 'background') paint(x, 'background-color', c.land)
    else if (id === 'park' || id === 'landcover_wood') paint(x, 'fill-color', c.green)
    else if (id === 'water') paint(x, 'fill-color', c.water)
    else if (id === 'waterway') paint(x, 'line-color', c.water)
    else if (id === 'landuse_residential') paint(x, 'fill-color', c.town)
    else if (id === 'building') {
      paint(x, 'fill-color', c.building)
      paint(x, 'fill-outline-color', c.edge)
    } else if (/^railway/.test(id)) {
      paint(x, 'line-color', /dash/.test(id) ? c.gap : c.rail)
      const wide = !/dash/.test(id)
      if (!/service/.test(id)) x.minzoom = 10
      paint(x, 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        10,
        wide ? 1 : 0.4,
        14,
        wide ? 3 : 1.6,
        18,
        wide ? 6 : 4,
      ])
    } else if (/casing/.test(id)) paint(x, 'line-color', c.casing)
    else if (/_inner/.test(id)) paint(x, 'line-color', c.major)
    else if (/^highway_(minor|path)/.test(id)) paint(x, 'line-color', c.minor)
    else if (/pier/.test(id)) paint(x, x.type === 'fill' ? 'fill-color' : 'line-color', c.land)
    else if (/aeroway/.test(id)) paint(x, x.type === 'fill' ? 'fill-color' : 'line-color', c.town)
    else if (/boundary/.test(id)) paint(x, 'line-color', c.edge)
    if (id === 'highway-name-major') x.minzoom = 14.4
    if (x.type === 'symbol') {
      if (x.layout?.['text-field']) x.layout['text-field'] = name
      paint(x, 'text-color', /^label/.test(id) ? c.place : c.text)
      paint(x, 'text-halo-color', c.halo)
      paint(x, 'text-halo-width', 1.4)
    }
  }
  layers.push({
    id: 'station-names',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'poi',
    minzoom: 13.2,
    filter: ['all', ['==', ['get', 'class'], 'railway'], ['==', ['get', 'subclass'], 'station']],
    layout: {
      'text-field': name,
      'text-font': ['Noto Sans Regular'],
      'text-size': 11.5,
      'text-padding': 8,
    },
    paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.5 },
  } as Layer)
  return { ...style, layers }
}
let download: Promise<StyleSpecification> | undefined
const getStyle = () =>
  (download ??= fetch(source)
    .then((r) => {
      if (!r.ok) throw Error('Map style ' + r.status)
      return r.json() as Promise<StyleSpecification>
    })
    .catch((e: unknown) => {
      download = undefined
      throw e
    }))
export const canDraw = () => {
  if (typeof WebGL2RenderingContext === 'undefined') return false
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}
export async function addStreets(map: L.Map, look: Look, ready: () => void, alive: () => boolean) {
  const style = await getStyle()
  if (!alive()) return
  const pane = map.createPane('streets')
  pane.style.zIndex = '180'
  pane.style.pointerEvents = 'none'
  const layer = Leaflet.maplibreGL({
    style: quiet(style, look),
    pane: 'streets',
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
  } as Parameters<typeof Leaflet.maplibreGL>[0])
  layer.addTo(map)
  map.attributionControl?.addAttribution(credit)
  const gl = layer.getMaplibreMap() as unknown as GlMap
  // Not on load: the street names come a moment later, and the map would look empty until then.
  gl.once('idle', ready)
  return {
    look: (next: Look) => gl.setStyle(quiet(style, next)),
    remove: () => {
      map.attributionControl?.removeAttribution(credit)
      layer.remove()
    },
  }
}
