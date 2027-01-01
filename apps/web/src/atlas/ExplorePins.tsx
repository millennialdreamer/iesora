import { useEffect, useRef, useState } from 'react'
import { Check, Heart, MapPinPlus, TrainFront, Flag } from 'lucide-react'
import type L from 'leaflet'
import { pick, yen, budgetGroup, type AtlasFrame, type AtlasEvent } from '@iesora/shared'
import './explore.css'
type Home = AtlasFrame['homes'][number]
type Props = { frame: AtlasFrame; view: { map: L.Map; size: L.Point }; emit: (event: AtlasEvent) => void }
// Grid in screen space: one representative per price label, saved and selected listings win their cell.
export function ExplorePins({ frame, view, emit }: Props) {
  const { map, size } = view,
    { lang, mode, monthlyMax, initialMax } = frame,
    l = pick(lang)
  const send = useRef(emit)
  useEffect(() => {
    send.current = emit
  }, [emit])
  const [group, show] = useState<Home[]>([])
  // A cluster opened before changing the scope must not keep hidden homes on screen.
  const available = group.length ? new Map(frame.homes.map((h) => [h.id, h])) : undefined
  const nearby = group.flatMap((p) => available?.get(p.id) ?? [])
  useEffect(() => {
    const pin = (e: L.LeafletMouseEvent) =>
      send.current({ action: 'pin', lat: e.latlng.lat, lng: e.latlng.lng })
    const save = () => {
      const { lat, lng } = map.getCenter()
      send.current({ action: 'camera', lat, lng, zoom: map.getZoom() })
      show([])
    }
    map.on('contextmenu', pin)
    map.on('moveend', save)
    return () => {
      map.off('contextmenu', pin)
      map.off('moveend', save)
    }
  }, [map])
  const band = (p: Home) => {
    if (frame.spotlight) return 0
    const group = budgetGroup(p.monthly, p.initial, monthlyMax, initialMax)
    return group === 'within' ? 0 : group === 'near' ? 1 : 2
  }
  const priority = (p: Home) => Number(p.id !== frame.selected) * 100 + Number(!p.saved) * 10 + band(p)
  const project = (p: { lat: number; lng: number }) => map.latLngToContainerPoint(p)
  const cells = new Map<string, { x: number; y: number; top: Home; rows: Home[] }>()
  const dots: string[][] = [[], [], []]
  const w = size.x < 600 ? 106 : 128,
    h = size.x < 600 ? 85 : 82
  const occupied: { x: number; y: number }[] = []
  const pins = [...(frame.pins ?? []), ...(frame.school ? [frame.school] : [])]
  const points = pins
    .filter((p, i) => pins.findIndex((k) => k.id === p.id) === i)
    .map((p) => ({ p, ...project(p) }))
  const bounds = map.getBounds()
  const west = bounds.getWest(),
    east = bounds.getEast(),
    north = bounds.getNorth(),
    south = bounds.getSouth()
  for (const p of frame.homes) {
    if (p.lat < south || p.lat > north || p.lng < west || p.lng > east) continue
    const { x, y } = project(p)
    if (x < 0 || y < 0 || x > size.x || y > size.y) continue
    const key = Math.floor(x / w) + ':' + Math.floor(y / h)
    const cell = cells.get(key)
    if (!cell) cells.set(key, { x, y, top: p, rows: [p] })
    else {
      cell.rows.push(p)
      if (priority(p) < priority(cell.top)) Object.assign(cell, { x, y, top: p })
    }
    dots[band(p)]!.push('M' + x + ' ' + y + 'h.1')
  }
  const labels = [...cells.values()]
    .sort((a, b) => priority(a.top) - priority(b.top))
    .filter((cell) => {
      const p = cell.top
      const x = Math.max(58, Math.min(size.x - 58, cell.x))
      let y = Math.max(34, Math.min(size.y - 49, cell.y))
      if (p.id === frame.selected) {
        // The selected price must never cover the destination label or the mode control.
        y = Math.max(85, Math.min(size.y - 95, y))
        const close = points.find((pin) => Math.abs(x - pin.x) < 104 && Math.abs(y - (pin.y - 16)) < 43)
        if (close) y = close.y + 36 < size.y - 70 ? close.y + 36 : close.y - 67
      }
      if (
        p.id !== frame.selected &&
        ((y < 79 && (x < 386 || x > size.x - 93)) || (y > size.y - 98 && x > size.x - 85))
      )
        return false
      if (
        p.id !== frame.selected &&
        (occupied.some((m) => Math.abs(x - m.x) < w - 8 && Math.abs(y - m.y) < 43) ||
          points.some((m) => Math.abs(x - m.x) < 76 && Math.abs(y - m.y) < 37))
      )
        return false
      occupied.push({ x, y })
      cell.x = x
      cell.y = y
      return true
    })
  const saved = frame.homes.filter(
    (p) => p.saved && bounds.contains([p.lat, p.lng]) && !labels.some((c) => c.top.id === p.id),
  )
  const line = frame.route
    ?.map((p) => {
      const v = project(p)
      return v.x + ',' + v.y
    })
    .join(' ')
  const place = () => {
    const { lat, lng } = map.getCenter()
    emit({ action: 'pin', lat, lng })
  }
  function select(p: Home) {
    show([])
    emit({ action: 'select', id: p.id })
  }
  const short = (n: number) =>
    lang === 'en' ? '¥' + Number((n / 1000).toFixed(1)) + 'k' : Number((n / 10000).toFixed(2)) + '万'
  return (
    <>
      <div className="xp-overlay">
        <svg width="100%" height="100%" aria-hidden="true">
          {dots.map((d, i) => (
            <path
              key={i}
              d={d.join('')}
              stroke={['#11634e', '#80b995', '#949d9d'][i]}
              strokeWidth={frame.homes.length > 600 ? 2.6 : 4}
              opacity={frame.homes.length > 600 ? 0.32 : 0.63}
              strokeLinecap="round"
            />
          ))}
          {labels
            .filter((v) => v.top.id === frame.selected)
            .map((v) => {
              const actual = project(v.top)
              return Math.abs(actual.y - v.y) > 12 || Math.abs(actual.x - v.x) > 18 ? (
                <g key={v.top.id}>
                  <line
                    x1={v.x}
                    y1={v.y}
                    x2={actual.x}
                    y2={actual.y}
                    stroke="rgb(170,60,32)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={actual.x}
                    cy={actual.y}
                    r={4}
                    fill="rgb(170,60,32)"
                    stroke="white"
                    strokeWidth={1.5}
                  />
                </g>
              ) : null
            })}
          {line && (
            <>
              <polyline points={line} fill="none" stroke="white" strokeWidth="6" />
              <polyline
                points={line}
                fill="none"
                stroke="#078462"
                strokeWidth="3.5"
                strokeDasharray="7 4"
              />
            </>
          )}
        </svg>
        {points.map(({ p, x, y }) => (
          <span className="xp-target" style={{ left: x, top: y }} key={p.id}>
            <Flag size={14} />
            <span>{p.name}</span>
          </span>
        ))}
        {saved.map((p) => {
          const { x, y } = project(p)
          return (
            <button
              key={p.id}
              type="button"
              className="xp-heart"
              aria-label={p.name}
              onClick={() => select(p)}
              style={{ left: x, top: y }}
            >
              <Heart size={16} fill="currentColor" />
            </button>
          )
        })}
        {labels.map(({ top: p, x, y, rows }) => {
          const price = mode === 'monthly' ? p.monthly : p.initial
          const badge = frame.spotlight ? p.badge : undefined
          const active = frame.selected === p.id
          return (
            <button
              key={p.id}
              type="button"
              className={'xp-price xp-band' + band(p)}
              aria-pressed={active}
              style={{ left: x, top: y }}
              aria-label={[p.name, frame.spotlight, badge ?? (price === undefined ? '?' : yen(price))]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                if (active && rows.length > 1) show(rows)
                else select(p)
              }}
            >
              {p.saved && <Heart size={13} fill="currentColor" />}
              {frame.spotlight && !p.saved && <Check className="xp-check" size={13} strokeWidth={3} />}
              {badge ?? (price === undefined ? '—' : short(price))}
              {rows.length > 1 && <small>+{rows.length - 1}</small>}
            </button>
          )
        })}
      </div>
      <button
        className="xp-drop"
        type="button"
        onClick={place}
        title={l('标记地图中心', '中心にピンを追加', 'Pin map centre')}
        aria-label={l('标记地图中心', '中心にピンを追加', 'Pin map centre')}
      >
        <MapPinPlus size={19} />
      </button>
      {nearby.length > 0 && (
        <div className="xp-list" role="dialog" aria-label={l('附近房源', '周辺の物件', 'Nearby homes')}>
          <button type="button" onClick={() => show([])}>
            {l('收起', '閉じる', 'Close')} ×
          </button>
          {nearby.map((p) => (
            <button type="button" key={p.id} onClick={() => select(p)}>
              <TrainFront size={14} />
              {p.name}　
              {p.badge ||
                (mode === 'monthly' ? yen(p.monthly) : p.initial === undefined ? '—' : yen(p.initial))}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
