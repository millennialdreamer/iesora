import { Map as Gl, NavigationControl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl'
import { sunAt, type Lang } from '@iesora/shared'
import { walkOf, type Place } from './around'
import { kinds, type Kind } from './brands'
import { block, choose, clearSpot, frame, heart, near, sized, unitOf, areaOf, type P } from './footprint'
import { blend } from './ink'
import { fonts, paper } from './paper'
import { signImage, signOf } from './signs'
import type { Ink } from './Stage'
import { toPoint, world, type CityHome } from './world'

export type Shot = 'room' | 'house' | 'area' | 'top'
type Spec = StyleSpecification['layers'][number]
const STOREY = 3.05
const empty = { type: 'FeatureCollection' as const, features: [] }
const ring = (n: number, r: number): P[] =>
  Array.from({ length: n + 1 }, (_, i) => [
    Math.sin((i / n) * 2 * Math.PI) * r,
    Math.cos((i / n) * 2 * Math.PI) * r,
  ])

/** The building a home is in, as a model that can be turned, on a map of the streets around it. */
export class Block {
  private map: Gl
  private at: { lat: number; lng: number }
  private base: P[] | undefined
  private core: P = [0, 0]
  private shown: Set<string>
  private chosen: Place | undefined
  private gone = false
  private searching = 0
  private still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  constructor(
    host: HTMLElement,
    private label: HTMLElement,
    private home: CityHome,
    private face: number,
    private places: Place[],
    private name: (p: Place) => string,
    private ink: Ink,
    private lang: Lang,
    private on: { pick: (p: Place | undefined) => void; ready: () => void },
  ) {
    this.at = toPoint(home.x, home.y)
    this.shown = new Set<string>(['station', ...kinds])
    const { lat, lng } = this.at
    this.map = new Gl({
      container: host,
      style: this.style(),
      center: [lng, lat],
      zoom: 14.6,
      minZoom: 13.9,
      maxZoom: 21.8,
      maxPitch: 72,
      pitch: 20,
      bearing: 0,
      maxBounds: [
        [lng - 0.03, lat - 0.024],
        [lng + 0.03, lat + 0.024],
      ],
      attributionControl: false,
      localIdeographFontFamily: fonts,
      canvasContextAttributes: { antialias: true },
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    })
    const { map } = this
    map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right')
    map.on('error', () => {})
    map.on('load', () => {
      this.on.ready()
      this.signs()
      this.look('room', 2600)
      this.find()
    })
    map.on('move', () => this.tag())
    map.on('click', (e) => {
      const hit = map.getLayer('spots') && map.queryRenderedFeatures(e.point, { layers: ['spots'] })[0]
      const p = hit && this.places.find((x) => x.key === hit.properties.key)
      this.on.pick(p || undefined)
    })
    map.on('mousemove', (e) => {
      const over = map.getLayer('spots') && map.queryRenderedFeatures(e.point, { layers: ['spots'] }).length
      map.getCanvas().style.cursor = over ? 'pointer' : ''
    })
  }
  private point([x, y]: P): [number, number] {
    const { lat, lng } = this.at
    return [lng + x / (111320 * Math.cos((lat * Math.PI) / 180)), lat - y / 110950]
  }
  private local([lng, lat]: number[]): P {
    return [
      (lng! - this.at.lng) * 111320 * Math.cos((this.at.lat * Math.PI) / 180),
      (this.at.lat - lat!) * 110950,
    ]
  }
  private shape(r: P[], properties = {}) {
    return {
      type: 'Feature' as const,
      properties,
      geometry: { type: 'Polygon' as const, coordinates: [[...r, r[0]!].map((p) => this.point(p))] },
    }
  }
  private model() {
    if (!this.base) return empty
    const { floors, floor, sqm, id } = this.home,
      unit = unitOf(this.base, this.face, sqm, id)
    // Walls that share a plane flicker, so each part stands a little inside the next.
    const rim = sized(this.base, 0.08)
    const { posts, panes } = frame(this.base)
    const features = [
      this.shape(this.base, { part: 'glass', from: 0, to: floors * STOREY }),
      this.shape(sized(this.base, -0.05), {
        part: 'level',
        from: (floor - 1) * STOREY,
        to: floor * STOREY,
      }),
      this.shape(sized(unit, -0.12), {
        part: 'room',
        from: (floor - 1) * STOREY + 0.24,
        to: floor * STOREY - 0.06,
      }),
      ...posts.map((r) => this.shape(r, { part: 'post', from: 0, to: floors * STOREY + 0.5 })),
    ]
    for (let i = 0; i <= floors; i++) {
      features.push(
        this.shape(rim, { part: 'slab', from: i * STOREY, to: i * STOREY + (i === floors ? 0.5 : 0.22) }),
      )
      if (i < floors && i !== floor - 1)
        for (const r of panes)
          features.push(this.shape(r, { part: 'pane', from: i * STOREY + 0.95, to: i * STOREY + 2.35 }))
    }
    return { type: 'FeatureCollection' as const, features }
  }
  private style(): StyleSpecification {
    const { ink } = this,
      style = paper(ink, this.lang, true),
      { edges } = world()
    const close = edges.filter((e) => {
      const xs = e.path.map((q) => q[0] - this.home.x),
        ys = e.path.map((q) => q[1] - this.home.y)
      return (
        Math.min(...xs) < 700 && Math.max(...xs) > -700 && Math.min(...ys) < 700 && Math.max(...ys) > -700
      )
    })
    const glass = ink.night ? '#dbe7ff' : '#8fb4e6'
    const part = (id: string, what: string, colour: string, opacity: number) => ({
      id,
      type: 'fill-extrusion',
      source: 'home',
      filter: ['==', ['get', 'part'], what],
      paint: {
        'fill-extrusion-color': colour,
        'fill-extrusion-base': ['get', 'from'],
        'fill-extrusion-height': ['get', 'to'],
        'fill-extrusion-opacity': opacity,
        'fill-extrusion-vertical-gradient': what !== 'room',
      },
    })
    const names = style.layers.findIndex((l) => l.type === 'symbol')
    const top = style.layers.splice(names)
    const wall = ink.night ? blend(ink.land, '#c5d2f2', 0.3) : blend(ink.land, '#ffffff', 0.35)
    const wide = ['interpolate', ['exponential', 1.5], ['zoom'], 13, 2.4, 16, 5, 19, 11]
    Object.assign(style.sources, {
      home: { type: 'geojson', data: this.model() },
      reach: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { what: 'out' },
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-9000, -9000],
                    [9000, -9000],
                    [9000, 9000],
                    [-9000, 9000],
                    [-9000, -9000],
                  ].map((p) => this.point(p as P)),
                  ring(90, 500).map((p) => this.point(p)),
                ],
              },
            },
            {
              type: 'Feature',
              properties: { what: 'ring' },
              geometry: { type: 'LineString', coordinates: ring(90, 500).map((p) => this.point(p)) },
            },
          ],
        },
      },
      tracks: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: close.map((e) => ({
            type: 'Feature',
            properties: { colour: this.colours[e.line] },
            geometry: {
              type: 'LineString',
              coordinates: e.path.map(([x, y]) => {
                const p = toPoint(x, y)
                return [p.lng, p.lat]
              }),
            },
          })),
        },
      },
      way: { type: 'geojson', data: this.way() },
      here: { type: 'geojson', data: this.here() },
      spots: { type: 'geojson', data: this.spots() },
    })
    style.layers.push(
      ...([
        {
          id: 'outside',
          type: 'fill',
          source: 'reach',
          filter: ['==', ['get', 'what'], 'out'],
          paint: { 'fill-color': ink.land, 'fill-opacity': 0.5 },
        },
        {
          id: 'track-edge',
          type: 'line',
          source: 'tracks',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ink.halo,
            'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 4.6, 16, 8, 19, 15],
          },
        },
        {
          id: 'track',
          type: 'line',
          source: 'tracks',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': ['get', 'colour'], 'line-width': wide },
        },
        {
          id: 'ring',
          type: 'line',
          source: 'reach',
          filter: ['==', ['get', 'what'], 'ring'],
          paint: {
            'line-color': ink.accent,
            'line-width': 2,
            'line-dasharray': [2, 2],
            'line-opacity': 0.8,
          },
        },
        {
          id: 'way',
          type: 'line',
          source: 'way',
          layout: { 'line-cap': 'round' },
          paint: { 'line-color': ink.accent, 'line-width': 5, 'line-dasharray': [0.1, 1.8] },
        },
      ] as unknown as Spec[]),
      ...top,
      ...([
        // The home first and the rest of the street thinly over it, so nothing in front can hide it.
        part('room', 'room', ink.accent, 1),
        part('level', 'level', ink.accent, 0.2),
        part('slabs', 'slab', '#ffffff', 0.78),
        part('posts', 'post', ink.night ? '#eef3ff' : '#5f7ba8', 0.85),
        part('panes', 'pane', ink.night ? '#ffe2a6' : '#5d93d8', ink.night ? 0.5 : 0.42),
        part('glass', 'glass', glass, 0.2),
        ...(['street', 'beside'] as const).map((which) => ({
          id: which,
          type: 'fill-extrusion',
          source: 'map',
          'source-layer': 'building',
          minzoom: 13.9,
          filter: this.others(which),
          paint: {
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 6],
              0,
              wall,
              60,
              blend(wall, ink.night ? '#8fa6dd' : '#b9c4d6', 0.5),
              180,
              blend(wall, ink.night ? '#8fa6dd' : '#8fa3c4', 0.7),
            ],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
            'fill-extrusion-opacity':
              which === 'street'
                ? ['interpolate', ['linear'], ['zoom'], 14, 0.8, 17, 0.7, 19, 0.5]
                : ['interpolate', ['linear'], ['zoom'], 15, 0.75, 17.5, 0.24],
          },
        })),
        {
          id: 'here',
          type: 'circle',
          source: 'here',
          maxzoom: 17.6,
          paint: {
            'circle-color': ink.accent,
            'circle-radius': 9,
            'circle-stroke-width': 3.5,
            'circle-stroke-color': '#ffffff',
          },
        },
        {
          id: 'spots',
          type: 'symbol',
          source: 'spots',
          filter: this.wanted(),
          layout: {
            'icon-image': ['get', 'sign'],
            'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.46, 16, 0.62, 18, 0.8],
            'icon-padding': 1,
            'symbol-sort-key': ['get', 'rank'],
            'text-field': ['step', ['zoom'], '', 16.3, ['get', 'name']],
            'text-font': ['Noto Sans Regular'],
            'text-size': 12,
            'text-anchor': 'top',
            'text-offset': [0, 1.35],
            'text-optional': true,
            'text-max-width': 8,
          },
          paint: { 'text-color': ink.ink, 'text-halo-color': ink.halo, 'text-halo-width': 1.6 },
        },
        {
          id: 'chosen',
          type: 'symbol',
          source: 'way',
          filter: ['has', 'sign'],
          layout: {
            'icon-image': ['get', 'sign'],
            'icon-size': 1,
            'icon-allow-overlap': true,
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 14,
            'text-anchor': 'top',
            'text-offset': [0, 1.8],
            'text-allow-overlap': true,
          },
          paint: { 'text-color': ink.ink, 'text-halo-color': ink.halo, 'text-halo-width': 2.4 },
        },
      ] as unknown as Spec[]),
    )
    return style
  }
  static colours: string[] = []
  private get colours() {
    return Block.colours
  }
  private sign(p: Place) {
    return p.kind + ':' + p.brand + (p.stop === undefined ? '' : ':' + p.stop)
  }
  private signs() {
    for (const p of this.places) {
      const id = this.sign(p)
      const add = () => {
        const pic = signImage(id, () => this.draw(p), add)
        if (pic && !this.gone && !this.map.hasImage(id)) this.map.addImage(id, pic, { pixelRatio: 2 })
      }
      add()
    }
  }
  draw: (p: Place) => string = (p) => signOf(p.kind, p.brand)
  private spots() {
    const rank = (p: Place) =>
      (p.kind === 'station' ? -900 : kinds.indexOf(p.kind) * 45) + p.metres - (p.brand ? 60 : 0)
    return {
      type: 'FeatureCollection' as const,
      features: this.places.map((p) => {
        const { lat, lng } = toPoint(p.x, p.y)
        return {
          type: 'Feature' as const,
          properties: { key: p.key, kind: p.kind, sign: this.sign(p), name: this.name(p), rank: rank(p) },
          geometry: { type: 'Point' as const, coordinates: [lng, lat] },
        }
      }),
    }
  }
  private wanted() {
    return [
      'all',
      ['in', ['get', 'kind'], ['literal', [...this.shown]]],
      ['!=', ['get', 'key'], this.chosen?.key ?? ''],
    ]
  }
  private here() {
    return {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Point' as const, coordinates: this.point(this.core) },
    }
  }
  /** Buildings next door are drawn thinner than the rest, so the home shows through them. */
  private others(which: 'street' | 'beside') {
    const far = ['distance', { type: 'Point', coordinates: this.point(this.core) }]
    return which === 'street' ? ['>', far, 70] : ['all', ['<=', far, 70], ['>', far, this.base ? 0.4 : -1]]
  }
  private way() {
    const p = this.chosen
    if (!p) return empty
    const { lat, lng } = toPoint(p.x, p.y)
    return {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'LineString' as const, coordinates: [this.point(this.core), [lng, lat]] },
        },
        {
          type: 'Feature' as const,
          properties: {
            sign: this.sign(p),
            name:
              this.name(p) +
              ' · ' +
              walkOf(p.metres) +
              ({ zh: ' 分钟', ja: '分', en: ' min' }[this.lang] ?? ''),
          },
          geometry: { type: 'Point' as const, coordinates: [lng, lat] },
        },
      ],
    }
  }
  /** Looks for the real building under the home once its streets have arrived. */
  private find = () => {
    if (this.gone || this.base) return
    const seen = this.map.querySourceFeatures('map', { sourceLayer: 'building' })
    const list: P[][] = []
    for (const f of seen) {
      const g = f.geometry
      for (const poly of g.type === 'Polygon'
        ? [g.coordinates]
        : g.type === 'MultiPolygon'
          ? g.coordinates
          : []) {
        const r = poly[0]!.slice(0, -1).map((c) => this.local(c))
        if (r.some(([x, y]) => Math.abs(x) < 130 && Math.abs(y) < 130)) list.push(r)
      }
    }
    if (!list.length && this.searching++ < 25) {
      setTimeout(this.find, 200)
      return
    }
    const { floors, sqm, id } = this.home
    // A home cannot stand on a railway or a road, whatever the sample point says.
    const rails: P[][] = [],
      roads: P[][] = []
    for (const f of this.map.querySourceFeatures('map', { sourceLayer: 'transportation' })) {
      const g = f.geometry,
        rail = /rail|transit/.test(String(f.properties.class))
      if (f.properties.brunnel === 'tunnel') continue
      for (const l of g.type === 'LineString'
        ? [g.coordinates]
        : g.type === 'MultiLineString'
          ? g.coordinates
          : [])
        (rail ? rails : roads).push(l.map((c) => this.local(c)))
    }
    const free = list.filter((r) => !near(rails, heart(r), 7))
    this.base = choose(free, floors, sqm)
    if (!this.base) {
      const r = block(floors, sqm, id),
        [x, y] = clearSpot(r, list, [...rails, ...roads])
      this.base = r.map((p) => [p[0] + x, p[1] + y])
    }
    this.core = heart(this.base)
    ;(this.map.getSource('home') as GeoJSONSource | undefined)?.setData(this.model())
    ;(this.map.getSource('here') as GeoJSONSource | undefined)?.setData(this.here())
    for (const which of ['street', 'beside'] as const)
      if (this.map.getLayer(which)) this.map.setFilter(which, this.others(which) as never)
    this.look(this.shot, 1500)
    this.tag()
  }
  /** The label floats at the height of the home itself. */
  private tag() {
    const { map } = this,
      { floor } = this.home
    if (!this.base) return
    const unit = heart(unitOf(this.base, this.face, this.home.sqm, this.home.id)),
      p = map.project(this.point(unit))
    const metre = (512 * 2 ** map.getZoom()) / (40075016.7 * Math.cos((this.at.lat * Math.PI) / 180))
    const lift = (floor - 0.4) * STOREY * metre * Math.sin((map.getPitch() * Math.PI) / 180)
    this.label.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - lift).toFixed(1)}px)`
    this.label.dataset.on = ''
  }
  private shot: Shot = 'room'
  look(shot: Shot, ms = 1400) {
    this.shot = shot
    const { floors, floor } = this.home,
      tall = floors * STOREY
    const front = this.face + 180
    const box = this.map.getContainer(),
      room = Math.min(box.clientWidth, box.clientHeight - 150)
    // Close enough for the building to fill about half of the view.
    const size = Math.max(tall, this.base ? Math.sqrt(areaOf(this.base)) * 1.25 : 12, 9)
    const close = Math.min(21.4, 19 + Math.log2((room * 0.43) / size / 8.27))
    const [zoom, pitch, bearing] = {
      room: [close + (floors > 6 ? 0.35 : 0.1), 58, front - 28],
      house: [close - 0.35, 66, front + 38],
      area: [box.clientWidth < 560 ? 14.55 : 15.1, 42, 0],
      top: [16.9, 0, 0],
    }[shot] as [number, number, number]
    // The eye rests half way up the building, so the ground point moves towards the viewer.
    const back = shot === 'room' ? floor * STOREY * 0.75 : shot === 'house' ? tall * 0.55 : 0,
      a = (bearing * Math.PI) / 180,
      up = back * Math.tan((Math.min(pitch, 60) * Math.PI) / 180) * 0.62
    const [x, y] = this.core
    this.map.easeTo({
      center: this.point([x + Math.sin(a) * up, y - Math.cos(a) * up]),
      zoom,
      pitch,
      bearing: ((bearing + 540) % 360) - 180,
      duration: this.still ? 0 : ms,
      essential: true,
    })
  }
  setKinds(shown: Iterable<Kind | 'station'>) {
    this.shown = new Set<string>(shown)
    if (this.map.getLayer('spots')) this.map.setFilter('spots', this.wanted() as never)
  }
  choose(p: Place | undefined) {
    this.chosen = p
    ;(this.map.getSource('way') as GeoJSONSource | undefined)?.setData(this.way())
    if (this.map.getLayer('spots')) this.map.setFilter('spots', this.wanted() as never)
    if (!p) return
    const { lat, lng } = toPoint(p.x, p.y),
      [a, b] = this.point(this.core)
    this.map.fitBounds(
      [
        [Math.min(lng, a), Math.min(lat, b)],
        [Math.max(lng, a), Math.max(lat, b)],
      ],
      {
        padding: { top: 130, bottom: 110, left: 70, right: 70 },
        maxZoom: 17.4,
        pitch: 45,
        bearing: this.map.getBearing(),
        duration: this.still ? 0 : 1100,
      },
    )
  }
  /** Turns the light to where the sun stands at an hour today. */
  sun(hour: number, month: number) {
    const { azimuth, height } = sunAt(hour, month)
    this.map.setLight({
      anchor: 'map',
      position: [1.4, azimuth, Math.max(12, 90 - Math.max(4, height))],
      color: height < 14 ? '#ffd2a0' : '#ffffff',
      intensity: this.ink.night ? 0.35 : height < 4 ? 0.18 : 0.28,
    })
  }
  dress(ink: Ink, lang: Lang) {
    if (ink === this.ink && lang === this.lang) return
    this.ink = ink
    this.lang = lang
    this.map.setStyle(this.style(), { diff: true })
    this.signs()
  }
  resize() {
    this.map.resize()
  }
  remove() {
    this.gone = true
    this.map.remove()
  }
}
