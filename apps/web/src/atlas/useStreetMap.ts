import { campusBasemap } from './campusBasemap'
import { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { AtlasFrame, AtlasBounds } from '@iesora/shared'

type LatLng = { lat: number; lng: number }
const toPair = (p: LatLng): [number, number] => [p.lat, p.lng]
const setView = (map: L.Map, frame: AtlasFrame, reset = false) => {
  const size = map.getSize(),
    small = size.x <= 580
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
  const bounds = L.latLngBounds(points.map(toPair))
  if (frame.school) bounds.extend(toPair(frame.school))
  if (frame.station) bounds.extend(toPair(frame.station))
  if (!bounds.isValid()) {
    map.setView([35.699, 139.729], 12, { animate: false })
    return
  }
  const left = Math.round(Math.min(size.x * 0.21, small ? 72 : 180))
  const right = Math.round(Math.min(size.x * 0.18, small ? 62 : 155))
  const top = Math.round(Math.min(size.y * 0.29, small ? 96 : 142))
  const bottom = Math.round(Math.min(size.y * 0.24, small ? 66 : 118))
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
  const ref = useRef<L.Map | null>(null)
  const layer = useRef<L.TileLayer | null>(null)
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
  const initialView = JSON.stringify([
    frame.homes.map((p) => [p.id, p.lat, p.lng]).sort(),
    frame.school?.id,
    frame.station?.id,
    frame.bounds,
  ])
  useEffect(() => {
    latest.current = frame
  }, [frame])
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
        campusBasemap(map, tiles, (ready) => {
          localReady = ready
          if (active && ready) change('tiles')
        })
      } else tiles.addTo(map)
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
      ref.current?.remove()
      ref.current = null
      layer.current = null
    }
  }, [fit, redraw])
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
    const map = ref.current,
      home = latest.current.homes.find((h) => h.id === frame.selected)
    if (!map || !home || !map.getSize().x) return
    const p = map.latLngToContainerPoint(home),
      size = map.getSize()
    if (p.x > 30 && p.x < size.x - 30 && p.y > 54 && p.y < size.y - 36) return
    auto.current = true
    map.panInside(home, { paddingTopLeft: [68, 90], paddingBottomRight: [65, 65], animate: false })
    auto.current = false
  }, [frame.selected])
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
    explore: (points: LatLng[]) => {
      const map = ref.current
      if (!map || !points.length) return
      const bounds = L.latLngBounds(points.map(toPair))
      map.fitBounds(bounds, { padding: [62, 65], maxZoom: Math.min(map.getZoom() + 3, 19), animate: false })
    },
  }
}
