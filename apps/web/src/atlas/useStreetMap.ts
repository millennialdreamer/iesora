import { campusBasemap, railLayer } from './campusBasemap'
import { mapInk, useLook } from '../looks/look'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { AtlasFrame, AtlasBounds } from '@iesora/shared'

type Streets = Awaited<ReturnType<typeof import('./vectorMap').addStreets>>
type LatLng = { lat: number; lng: number }
const toPair = (p: LatLng): [number, number] => [p.lat, p.lng]
const setView = (map: L.Map, frame: AtlasFrame, reset = false) => {
  const size = map.getSize(),
    small = size.x <= 580
  if (frame.camera && !reset) {
    map.setView(frame.camera, frame.camera.zoom, { animate: false })
    return
  }
  const b = frame.bounds
  if (b && !reset) {
    map.fitBounds(
      [
        [b.south, b.west],
        [b.north, b.east],
      ],
      { animate: false, maxZoom: 19 },
    )
    return
  }
  const points = [...frame.homes]
  // With homes all over the city, open on the middle of them rather than on the whole plain.
  const wide = !frame.keepAll && points.length > 60 && !frame.school && !frame.station && !frame.poly
  const cut = (key: 'lat' | 'lng', at: number) => {
    const line = points.map((p) => p[key]).sort((a, b) => a - b)
    return line[Math.round((line.length - 1) * at)]!
  }
  const bounds = wide
    ? L.latLngBounds([cut('lat', 0.14), cut('lng', 0.24)], [cut('lat', 0.86), cut('lng', 0.9)])
    : L.latLngBounds(points.map(toPair))
  if (frame.school) bounds.extend(toPair(frame.school))
  if (frame.station) bounds.extend(toPair(frame.station))
  for (const p of frame.poly ?? []) bounds.extend(toPair(p))
  if (!bounds.isValid()) {
    map.setView([35.699, 139.729], 12, { animate: false })
    return
  }
  const left = Math.round(Math.min(size.x * 0.14, small ? 56 : 110))
  const right = Math.round(Math.min(size.x * 0.14, small ? 56 : 110))
  const top = Math.round(Math.min(size.y * 0.26, small ? 92 : 124))
  const bottom = Math.round(Math.min(size.y * 0.2, small ? 60 : 90))
  map.fitBounds(bounds, {
    maxZoom: 16,
    animate: false,
    paddingTopLeft: [left, top],
    paddingBottomRight: [right, bottom],
  })
}
const readBounds = (map: L.Map): AtlasBounds => {
  const b = map.getBounds()
  const round = (n: number) => Number(n.toFixed(7))
  return {
    south: round(b.getSouth()),
    north: round(b.getNorth()),
    west: round(b.getWest()),
    east: round(b.getEast()),
  }
}
export function useStreetMap(frame: AtlasFrame, detail: boolean) {
  const node = useRef<HTMLDivElement>(null)
  const ink = mapInk[useLook()][frame.dark ? 1 : 0]
  const colours = useRef(ink)
  const ref = useRef<L.Map | null>(null)
  const layer = useRef<L.TileLayer | null>(null)
  const streets = useRef<Streets | undefined>(undefined)
  const recolour = useRef<((ink: typeof colours.current) => void) | undefined>(undefined)
  const latest = useRef(frame)
  const [view, refresh] = useState<{ map: L.Map; size: L.Point }>()
  const [area, mark] = useState<AtlasBounds>()
  const [status, change] = useState<'loading' | 'tiles' | 'error'>('loading')
  const auto = useRef(false)
  const moved = useRef(false)
  const redraw = useCallback((map: L.Map) => {
    refresh({ map, size: map.getSize() })
  }, [])
  const fit = useCallback(
    (reset = false) => {
      const map = ref.current
      if (!map || !map.getSize().x || !map.getSize().y) return
      auto.current = true
      map.stop()
      setView(map, latest.current, reset)
      auto.current = false
      moved.current = false
      mark(undefined)
      redraw(map)
    },
    [redraw],
  )
  const positions = useMemo(
    () =>
      frame.homes
        .map((p) => [p.id, p.lat, p.lng].join(','))
        .sort()
        .join('|'),
    [frame.homes],
  )
  const initialView = useMemo(
    () =>
      JSON.stringify([
        frame.camera,
        frame.keepAll,
        positions,
        frame.school?.id,
        frame.station?.id,
        frame.bounds,
        frame.poly,
      ]),
    [frame.camera, frame.keepAll, positions, frame.school?.id, frame.station?.id, frame.bounds, frame.poly],
  )
  useEffect(() => {
    latest.current = frame
    colours.current = ink
  }, [frame, ink])
  useEffect(() => {
    const el = node.current
    if (!el) return
    let active = true,
      raf = 0,
      manual = false,
      timeout: number | undefined
    let width = 0,
      height = 0
    const signal = () => {
      if (!auto.current) manual = true
    }
    const setup = () => {
      if (!active || !el.clientWidth || !el.clientHeight) return
      if (width === el.clientWidth && height === el.clientHeight) return
      width = el.clientWidth
      height = el.clientHeight
      if (ref.current) {
        auto.current = true
        ref.current.invalidateSize({ animate: false })
        auto.current = false
        if (!moved.current) fit()
        else {
          redraw(ref.current)
          mark(readBounds(ref.current))
        }
        return
      }
      const map = L.map(el, {
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom: false,
        zoomSnap: 0.25,
        zoomDelta: 1,
        minZoom: 5,
        maxZoom: 19,
        zoomAnimation: false,
        maxBounds: [
          [-84, -179.9],
          [84, 179.9],
        ],
        maxBoundsViscosity: 1,
      })
      ref.current = map
      map.attributionControl.setPrefix(false)
      fit()
      const refreshPositions = () => {
        if (raf) return
        raf = window.requestAnimationFrame(() => {
          raf = 0
          if (active) redraw(map)
        })
      }
      map.on('dragstart zoomstart boxzoomstart', signal)
      map.on('move zoom', refreshPositions)
      map.on('moveend', () => {
        if (!active) return
        if (manual && !auto.current) {
          manual = false
          moved.current = true
          mark(readBounds(map))
        }
        refreshPositions()
      })
      el.addEventListener('keydown', signal)
      const url = import.meta.env.VITE_OSM_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      const tiles = L.tileLayer(url, {
        maxZoom: 19,
        noWrap: true,
        keepBuffer: 1,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      })
      layer.current = tiles
      let localReady = false
      const update = () => {
        if (!active) return
        const good = localReady || el.querySelector('.leaflet-tile-loaded')
        change(good ? 'tiles' : 'error')
      }
      tiles.on('tileload', () => {
        if (active) change('tiles')
      })
      tiles.on('load', update)
      if (import.meta.env.MODE === 'experience') {
        tiles.options.attribution = ''
        recolour.current = campusBasemap(map, tiles, colours.current, (ready) => {
          localReady = ready
          if (active && ready) change('tiles')
        })
      } else {
        // The vector map is the normal one. Old devices and a blocked map host get the plain tiles.
        const plain = () => {
          if (active && !localReady && !map.hasLayer(tiles)) tiles.addTo(map)
        }
        if (typeof WebGL2RenderingContext === 'undefined') plain()
        else {
          const spare = window.setTimeout(plain, 3500)
          void import('./vectorMap')
            .then((m) => {
              if (!m.canDraw()) return plain()
              return m
                .addStreets(
                  map,
                  { ink: colours.current, dark: !!latest.current.dark, lang: latest.current.lang },
                  () => {
                    localReady = true
                    window.clearTimeout(spare)
                    if (!active) return
                    tiles.remove()
                    change('tiles')
                  },
                  () => active,
                )
                .then((s) => void (streets.current = s))
            })
            .catch(plain)
        }
      }
      timeout = window.setTimeout(update, 8500)
      L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 72 }).addTo(map)
      redraw(map)
    }
    setup()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(setup)
    observer?.observe(el)
    window.addEventListener('resize', setup)
    return () => {
      active = false
      observer?.disconnect()
      window.removeEventListener('resize', setup)
      el.removeEventListener('keydown', signal)
      window.clearTimeout(timeout)
      window.cancelAnimationFrame(raf)
      streets.current?.remove()
      streets.current = undefined
      recolour.current = undefined
      ref.current?.remove()
      ref.current = null
      layer.current = null
    }
  }, [fit, redraw])
  useEffect(() => {
    recolour.current?.(ink)
    streets.current?.look({ ink, dark: !!frame.dark, lang: frame.lang })
  }, [ink, frame.dark, frame.lang])
  useEffect(() => (view?.map ? railLayer(view.map, ink) : undefined), [view?.map, ink])
  // Expanding a detail map must keep the same Leaflet instance and the user's zoom.
  useEffect(() => {
    if (!view?.map) return
    if (detail) view.map.scrollWheelZoom.disable()
    else view.map.scrollWheelZoom.enable()
  }, [detail, view?.map])
  useEffect(() => {
    fit()
  }, [initialView, fit])
  useEffect(() => {
    if (frame.explore && frame.camera) return
    const map = ref.current,
      home = latest.current.homes.find((h) => h.id === frame.selected)
    if (!map || !home || !map.getSize().x) return
    const p = map.latLngToContainerPoint(home),
      size = map.getSize()
    if (p.x > 30 && p.x < size.x - 30 && p.y > 54 && p.y < size.y - 36) return
    auto.current = true
    if (frame.explore) map.panTo(home, { animate: false })
    else map.panInside(home, { paddingTopLeft: [68, 90], paddingBottomRight: [65, 65], animate: false })
    auto.current = false
  }, [frame.selected, view?.map, initialView])
  return {
    node,
    view,
    area,
    status,
    retry: () => {
      layer.current?.redraw()
    },
    reset: () => fit(true),
    zoom: (delta: number) => ref.current?.zoomIn(delta, { animate: false }),
    /** Close enough to read the streets around one home. */
    focus: (p: LatLng) => {
      const map = ref.current
      if (map) map.setView(toPair(p), Math.max(map.getZoom(), 16), { animate: false })
    },
    explore: (points: LatLng[]) => {
      const map = ref.current
      if (!map || !points.length) return
      const bounds = L.latLngBounds(points.map(toPair))
      map.fitBounds(bounds, { padding: [62, 65], maxZoom: Math.min(map.getZoom() + 3, 19), animate: false })
    },
  }
}
