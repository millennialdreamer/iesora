import { Map as Gl, type StyleSpecification, type LayerSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Lang } from '@iesora/shared'
import { blend } from './ink'
import type { Ink } from './Stage'
import { TILE, toPoint } from './world'

type Name = ['coalesce', ...unknown[]]
const nameIn = (lang: Lang): Name =>
  lang === 'zh'
    ? ['coalesce', ['get', 'name:zh-Hans'], ['get', 'name:zh'], ['get', 'name']]
    : lang === 'en'
      ? ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]
      : ['coalesce', ['get', 'name:ja'], ['get', 'name']]
/** Widths that grow with the zoom. */
const grow = (...stops: number[]) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops]

/** The printed city: land, water, streets and names, in the colours of the appearance. `near` is the street-level sheet. */
export function paper(ink: Ink, lang: Lang, near: boolean): StyleSpecification {
  const { land, water, park, night } = ink
  const mix = (c: string, k: number) => blend(land, c, k)
  const road = night ? mix('#a9b8d8', 0.2) : '#ffffff',
    edge = night ? mix('#000000', 0.35) : mix('#6a6354', 0.2),
    major = night ? mix('#d8b978', 0.36) : '#ffeec2',
    majorEdge = night ? edge : mix('#c79a3c', 0.52),
    motor = night ? mix('#e0a24e', 0.5) : '#fbd48a',
    built = night ? mix('#b9c6e6', 0.13) : mix('#7d7362', 0.13),
    ground = ink.name
  const tunnel = ['==', ['get', 'brunnel'], 'tunnel']
  const cls = (...c: string[]) => ['all', ['in', ['get', 'class'], ['literal', c]], ['!', tunnel]]
  const street = (
    id: string,
    classes: string[],
    minzoom: number,
    colour: string,
    side: string,
    width: number[],
    more: number[],
  ): object[] => [
    {
      id: id + '-edge',
      type: 'line',
      source: 'map',
      'source-layer': 'transportation',
      minzoom: Math.max(minzoom, 11),
      filter: cls(...classes),
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: { 'line-color': side, 'line-width': grow(...more) },
    },
    {
      id,
      type: 'line',
      source: 'map',
      'source-layer': 'transportation',
      minzoom,
      filter: cls(...classes),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colour, 'line-width': grow(...width) },
    },
  ]
  const sets = [
    street(
      'lane',
      ['minor', 'service'],
      12.6,
      road,
      edge,
      [12.6, 0.4, 14, 1.6, 16, 6, 18, 18],
      [12.6, 0.4, 14, 2.4, 16, 7.4, 18, 20],
    ),
    street(
      'middle',
      ['secondary', 'tertiary'],
      10.5,
      road,
      edge,
      [10.5, 0.4, 12, 1.4, 14, 4, 16, 11, 18, 26],
      [11, 1, 12, 2.3, 14, 5.4, 16, 12.6, 18, 28],
    ),
    street(
      'main',
      ['primary', 'trunk'],
      9,
      major,
      majorEdge,
      [9, 0.6, 11, 1.4, 12, 2.2, 14, 5.4, 16, 14, 18, 32],
      [11, 2.2, 12, 3.4, 14, 7, 16, 16, 18, 34],
    ),
    street(
      'motor',
      ['motorway'],
      8,
      motor,
      majorEdge,
      [8, 0.7, 11, 1.8, 12, 2.6, 14, 6, 16, 14, 18, 30],
      [11, 2.8, 12, 4, 14, 7.8, 16, 16, 18, 32],
    ),
  ]
  const words = (id: string, layer: string, more: object, text: object, paint: object) => ({
    id,
    type: 'symbol',
    source: 'map',
    'source-layer': layer,
    ...more,
    layout: { 'text-field': nameIn(lang), 'text-font': ['Noto Sans Regular'], 'text-padding': 6, ...text },
    paint: { 'text-color': ground, 'text-halo-color': land, 'text-halo-width': 1.4, ...paint },
  })
  const fill = (id: string, layer: string, filter: unknown, colour: string, more = {}) => ({
    id,
    type: 'fill',
    source: 'map',
    'source-layer': layer,
    ...(filter ? { filter } : {}),
    paint: { 'fill-color': colour, 'fill-antialias': true, ...more },
  })
  const has = (...c: string[]) => ['in', ['get', 'class'], ['literal', c]]
  const layers = [
    { id: 'land', type: 'background', paint: { 'background-color': land } },
    fill(
      'shops',
      'landuse',
      has('commercial', 'retail'),
      mix(night ? '#e8a36a' : '#ffb27a', night ? 0.07 : 0.14),
    ),
    fill('works', 'landuse', has('industrial', 'railway', 'garages'), mix('#8b93a8', 0.12)),
    fill(
      'learn',
      'landuse',
      has('school', 'university', 'college', 'kindergarten', 'library'),
      mix('#c9a13c', 0.16),
    ),
    fill('care', 'landuse', has('hospital'), mix('#e8636b', 0.16)),
    fill('green', 'landcover', has('grass', 'wood', 'farmland'), park),
    fill('gardens', 'park', undefined, park),
    fill(
      'graves',
      'landuse',
      has('cemetery', 'pitch', 'stadium', 'playground', 'zoo'),
      blend(park, land, 0.35),
    ),
    fill('water', 'water', ['!', tunnel], water),
    {
      id: 'stream',
      type: 'line',
      source: 'map',
      'source-layer': 'waterway',
      filter: ['!', tunnel],
      paint: { 'line-color': water, 'line-width': grow(9, 0.8, 13, 2.4, 17, 9) },
    },
    fill('runway', 'aeroway', ['==', ['geometry-type'], 'Polygon'], mix('#8b93a8', 0.2)),
    // Casings first, so that streets join without seams.
    ...sets.map((s) => s[0]),
    ...sets.map((s) => s[1]),
    {
      id: 'paths',
      type: 'line',
      source: 'map',
      'source-layer': 'transportation',
      minzoom: 14.6,
      filter: cls('path', 'pedestrian'),
      paint: { 'line-color': edge, 'line-width': grow(14.6, 0.8, 18, 3), 'line-dasharray': [2, 1.4] },
    },
    ...(near
      ? []
      : [
          {
            id: 'houses',
            type: 'fill',
            source: 'map',
            'source-layer': 'building',
            minzoom: 13,
            paint: {
              'fill-color': built,
              'fill-outline-color': night ? mix('#b9c6e6', 0.26) : mix('#7d7362', 0.3),
              'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.9],
            },
          },
        ]),
    words(
      'roads-names',
      'transportation_name',
      {
        minzoom: 13.6,
        filter: has('motorway', 'trunk', 'primary', 'secondary', 'tertiary', ...(near ? ['minor'] : [])),
      },
      {
        'symbol-placement': 'line',
        'text-pitch-alignment': 'viewport',
        'text-size': grow(13, 9.5, 17, 13),
        'symbol-spacing': 420,
      },
      { 'text-color': blend(land, ground, 0.72) },
    ),
    words(
      'water-names',
      'water_name',
      { minzoom: 10 },
      { 'text-size': 12, 'text-letter-spacing': 0.12, 'text-max-width': 6 },
      {
        'text-color': night ? blend(water, '#ffffff', 0.5) : blend(water, '#0b3f78', 0.62),
        'text-halo-color': water,
      },
    ),
    words(
      'stream-names',
      'waterway',
      { minzoom: 12 },
      { 'symbol-placement': 'line', 'text-size': 11.5, 'text-letter-spacing': 0.1, 'symbol-spacing': 500 },
      {
        'text-color': night ? blend(water, '#ffffff', 0.5) : blend(water, '#0b3f78', 0.62),
        'text-halo-color': water,
      },
    ),
    words(
      'garden-names',
      'poi',
      {
        minzoom: 12.4,
        filter: [
          'all',
          has('park', 'zoo', 'garden', 'golf', 'cemetery'),
          ['<=', ['get', 'rank'], near ? 60 : 12],
        ],
      },
      { 'text-size': 11.5, 'text-max-width': 7 },
      {
        'text-color': night ? blend(park, '#c9ffd2', 0.55) : blend(park, '#1c5a2a', 0.8),
        'text-halo-color': park,
      },
    ),
    words(
      'sights',
      'poi',
      {
        minzoom: 13,
        filter: [
          'all',
          has(
            'attraction',
            'museum',
            'castle',
            'stadium',
            'college',
            'place_of_worship',
            'town_hall',
            'theatre',
          ),
          ['<=', ['get', 'rank'], 20],
        ],
      },
      { 'text-size': 11, 'text-max-width': 7 },
      { 'text-color': blend(land, ground, 0.85) },
    ),
    words(
      'quarters',
      'place',
      { minzoom: 12.8, maxzoom: 16, filter: has('neighbourhood', 'suburb', 'quarter') },
      { 'text-size': grow(12.5, 10.5, 15, 13), 'text-letter-spacing': 0.08, 'text-max-width': 6 },
      { 'text-color': blend(land, ground, 0.66) },
    ),
  ]
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      map: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: '© OpenStreetMap · OpenMapTiles · OpenFreeMap',
      },
    },
    layers: layers as unknown as LayerSpecification[],
  }
}
export const fonts = "'PingFang SC','Hiragino Sans','Noto Sans SC','Microsoft YaHei',sans-serif"

/** The printed map under the lights. The stage above decides where to look. */
export class Under {
  private map: Gl
  constructor(host: HTMLElement, ink: Ink, lang: Lang, ready: () => void) {
    this.map = new Gl({
      container: host,
      style: paper(ink, lang, false),
      interactive: false,
      attributionControl: false,
      fadeDuration: 120,
      localIdeographFontFamily: fonts,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      maxZoom: 20,
    })
    this.map.on('error', () => {})
    this.map.once('load', ready)
  }
  look(ink: Ink, lang: Lang) {
    this.map.setStyle(paper(ink, lang, false), { diff: true })
  }
  view(v: { cx: number; cy: number; scale: number }) {
    const { lat, lng } = toPoint(v.cx, v.cy)
    this.map.jumpTo({ center: [lng, lat], zoom: Math.log2((4096 * TILE * v.scale) / 512) })
    // Drawn at once, so the lights and the streets never drift apart.
    this.map.redraw()
  }
  resize() {
    this.map.resize()
  }
  remove() {
    this.map.remove()
  }
}
