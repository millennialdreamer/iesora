import { useEffect, useRef, useState, type PointerEvent } from 'react'
import L from 'leaflet'
import { reachCircles, walkRadiusMeters, type AtlasFrame } from '@iesora/shared'

type Point = { lat: number; lng: number }
export const reachBands = [
  { min: 45, color: '#8ec5e6' },
  { min: 30, color: '#58b59b' },
  { min: 15, color: '#0c7a63' },
] as const
export const floodBands = [
  { color: '#f7f5a9', label: '0.5' },
  { color: '#ffd8c0', label: '3' },
  { color: '#ffb7b7', label: '5' },
  { color: '#ff9191', label: '10m' },
] as const
/** Where the campus can be reached in 15, 30 and 45 minutes. Flat bands: overlaps never add up. */
export function useReach(map: L.Map | undefined, center: Point | undefined, on: boolean) {
  const lat = center?.lat,
    lng = center?.lng
  useEffect(() => {
    if (!map || lat === undefined || lng === undefined || !on) return
    const pane = map.getPane('reach') ?? map.createPane('reach')
    pane.style.zIndex = '350'
    pane.style.opacity = '0.38'
    pane.style.pointerEvents = 'none'
    const renderer = L.canvas({ pane: 'reach', padding: 0.3 })
    const group = L.layerGroup().addTo(map)
    for (const { min, color } of reachBands)
      for (const c of reachCircles({ lat, lng }, min))
        L.circle([c.lat, c.lng], {
          radius: c.meters,
          renderer,
          pane: 'reach',
          stroke: false,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(group)
    return () => {
      group.remove()
      renderer.remove()
    }
  }, [map, lat, lng, on])
}
export function useWalkRings(map: L.Map | undefined, center: Point | undefined, on: boolean) {
  const lat = center?.lat,
    lng = center?.lng
  useEffect(() => {
    if (!map || lat === undefined || lng === undefined || !on) return
    const group = L.layerGroup().addTo(map)
    for (const min of [20, 10])
      L.circle([lat, lng], {
        radius: walkRadiusMeters(min),
        interactive: false,
        weight: 2,
        opacity: 0.84,
        color: min === 20 ? '#256485' : '#0b695a',
        fillColor: min === 20 ? '#397b9c' : '#128c71',
        fillOpacity: min === 20 ? 0.07 : 0.13,
        dashArray: min === 20 ? '6 5' : undefined,
      }).addTo(group)
    return () => {
      group.remove()
    }
  }, [map, lat, lng, on])
}
export function useFlood(map: L.Map | undefined, on: boolean) {
  useEffect(() => {
    if (!map || !on) return
    const pane = map.getPane('flood') ?? map.createPane('flood')
    pane.style.zIndex = '340'
    pane.style.pointerEvents = 'none'
    const layer = L.tileLayer(
      'https://disaportaldata.gsi.go.jp/raster/01_flood_l2_shinsuishin_data/{z}/{x}/{y}.png',
      {
        pane: 'flood',
        minZoom: 5,
        maxNativeZoom: 17,
        maxZoom: 19,
        opacity: 0.68,
        attribution:
          '<a href="https://disaportal.gsi.go.jp/" target="_blank" rel="noopener">ハザードマップポータルサイト</a>',
      },
    ).addTo(map)
    return () => {
      layer.remove()
    }
  }, [map, on])
}
export function usePolygon(map: L.Map | undefined, poly: AtlasFrame['poly']) {
  const key = JSON.stringify(poly)
  useEffect(() => {
    if (!map || !poly?.length) return
    const shape = L.polygon(
      poly.map((p) => [p.lat, p.lng] as [number, number]),
      { interactive: false, color: '#0b695a', weight: 3, fillColor: '#128c71', fillOpacity: 0.1 },
    ).addTo(map)
    return () => {
      shape.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])
}
/** One finger or the mouse draws a closed area. */
export function DrawArea({
  map,
  hint,
  done,
}: {
  map: L.Map
  hint: string
  done: (poly?: Point[]) => void
}) {
  const [line, set] = useState<L.Point[]>([])
  const points = useRef<L.Point[] | undefined>(undefined)
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return L.point(e.clientX - box.left, e.clientY - box.top)
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      done()
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [done])
  return (
    <div
      className="am-draw"
      role="application"
      aria-label={hint}
      onPointerDown={(e) => {
        if (!e.isPrimary) return
        e.currentTarget.setPointerCapture?.(e.pointerId)
        points.current = [at(e)]
      }}
      onPointerMove={(e) => {
        if (!points.current || !e.isPrimary) return
        const p = at(e)
        if (p.distanceTo(points.current.at(-1)!) < 4) return
        points.current.push(p)
        set([...points.current])
      }}
      onPointerCancel={() => {
        points.current = undefined
        set([])
      }}
      onPointerUp={() => {
        const drawn = points.current ?? []
        points.current = undefined
        set([])
        const size = drawn.length ? L.bounds(drawn).getSize() : L.point(0, 0)
        if (drawn.length < 3 || size.x < 24 || size.y < 24) return
        let simple = drawn
        for (let k = 3; simple.length > 40; k += 3) simple = L.LineUtil.simplify(drawn, k)
        if (simple.length < 3) return
        done(
          simple.map((p) => {
            const { lat, lng } = map.containerPointToLatLng(p)
            return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) }
          }),
        )
      }}
    >
      <svg aria-hidden="true">
        <polygon points={line.map((p) => p.x + ',' + p.y).join(' ')} />
      </svg>
      {!line.length && <p>{hint}</p>}
    </div>
  )
}
