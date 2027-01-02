import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Minus, Plus, Ruler, Scan } from 'lucide-react'
import {
  cable,
  clash,
  dimensions,
  drawingFrame,
  inRect,
  limit,
  metres,
  palette,
  pick,
  planDrawing,
  wallPoint,
  type Apartment,
  type Lang,
  type Piece,
  type Point,
  type StudioState,
} from '@iesora/shared'
import type { Focus, SceneEvents } from './engine'

type Props = Pick<SceneEvents, 'move' | 'select'> & {
  a: Apartment
  state: StudioState
  focus?: Focus
  lang: Lang
  dark: boolean
}
export function Board({ a, state: s, focus, lang, dark, move, select }: Props) {
  const l = pick(lang)
  const [measuring, measure] = useState(false)
  const [points, place] = useState<Point[]>([])
  const dragging = useRef<{ item: Piece; dx: number; dz: number; out?: Piece }>(undefined)
  const { left, top, scale } = drawingFrame(a)
  const src = useMemo(() => {
    const curtains = s.curtains
    return (
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        planDrawing(a, {
          wire: true,
          lang,
          night: dark,
          curtains,
          hour: s.hour,
          month: s.month,
          overcast: s.weather !== 'clear',
        }),
      )
    )
  }, [a, s.curtains, s.hour, s.month, s.weather, dark, lang])
  type Finger = { x: number; y: number }
  type Pose = Finger & { zoom: number }
  const frame = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [transform, paint] = useState<Pose>({ x: 0, y: 0, zoom: 1 })
  const camera = useRef(transform)
  const fingers = useRef(new Map<number, Finger>())
  const action = useRef<{
    start: Finger
    source: Pose
    pick?: Focus
    initial: Point
    shift?: boolean
    gap?: number
    pair?: boolean
  }>(undefined)
  const align = (target: Pose) => {
    const size = sheet.current?.offsetWidth ?? 0
    const range = (size * (target.zoom - 1)) / 2
    camera.current = {
      zoom: target.zoom,
      x: limit(target.x, -range, range),
      y: limit(target.y, -range, range),
    }
    paint(camera.current)
  }
  const zoomAt = (value: number, anchor?: Finger) => {
    const v = camera.current,
      n = limit(value, 1, 5)
    const x = anchor?.x ?? 0,
      y = anchor?.y ?? 0
    align({ zoom: n, x: x - ((x - v.x) * n) / v.zoom, y: y - ((y - v.y) * n) / v.zoom })
  }
  const coord = (x: number, y: number) => {
    const rect = sheet.current!.getBoundingClientRect()
    return {
      x: x - rect.left - rect.width / 2 + camera.current.x,
      y: y - rect.top - rect.height / 2 + camera.current.y,
    }
  }
  const toModel = (e: PointerEvent<HTMLDivElement>) => {
    const box = sheet.current!.getBoundingClientRect()
    const u = ((e.clientX - box.left) * 520) / box.width,
      v = ((e.clientY - box.top) * 520) / box.height
    return { x: (u - left) / scale, z: (v - top) / scale }
  }
  const pinch = () => {
    const [p, q] = Array.from(fingers.current.values())
    return p && q
      ? {
          center: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 },
          gap: Math.max(2, Math.hypot(p.x - q.x, p.y - q.y)),
        }
      : undefined
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button') || fingers.current.size >= 2) return
    const initial = toModel(e)
    const start = coord(e.clientX, e.clientY)
    const hit = (e.target as Element).closest<SVGElement>('[data-hit]')
    const pick = hit ? { what: hit.dataset.hit as Focus['what'], id: Number(hit.dataset.id) } : undefined
    fingers.current.set(e.pointerId, start)
    e.currentTarget.setPointerCapture(e.pointerId)
    const two = pinch()
    if (two) {
      if (dragging.current?.out) move(dragging.current.out, true)
      dragging.current = undefined
      action.current = { initial, start: two.center, gap: two.gap, source: camera.current, pair: true }
      return
    }
    action.current = { initial, start, pick, source: camera.current }
    if (!measuring && pick?.what === 'piece') {
      const item = s.items.find((v) => v.id === pick.id)
      if (item) dragging.current = { item, dx: item.x - initial.x, dz: item.z - initial.z }
    }
  }
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const press = action.current
    if (!press || !fingers.current.has(e.pointerId)) return
    const now = coord(e.clientX, e.clientY)
    fingers.current.set(e.pointerId, now)
    const { start, source } = press
    if (press.pair) {
      const two = pinch()
      if (!two || !press.gap) return
      const zoom = limit((source.zoom * two.gap) / press.gap, 1, 5)
      align({
        zoom,
        x: two.center.x - ((start.x - source.x) * zoom) / source.zoom,
        y: two.center.y - ((start.y - source.y) * zoom) / source.zoom,
      })
      return
    }
    const x = now.x - start.x,
      y = now.y - start.y
    if (!press.shift && Math.hypot(x, y) < 4) return
    press.shift = true
    const d = dragging.current
    if (!d) {
      if (source.zoom > 1) align({ zoom: source.zoom, x: source.x + x, y: source.y + y })
      return
    }
    const p = toModel(e)
    d.out = { ...d.item, x: p.x + d.dx, z: p.z + d.dz }
    move(d.out, false)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.delete(e.pointerId)) return
    const press = action.current,
      d = dragging.current
    if (fingers.current.size) return
    action.current = undefined
    dragging.current = undefined
    if (d?.out) {
      move(d.out, true)
      return
    }
    if (!press || press.pair || press.shift || e.type === 'pointercancel') return
    const { initial } = press
    if (measuring) {
      const tol = Math.min(0.18, (8 * 520) / (sheet.current!.getBoundingClientRect().width * scale))
      const p = { x: limit(initial.x, 0, a.width), z: limit(initial.z, 0, a.depth + a.balcony) }
      if (Math.hypot(p.x - initial.x, p.z - initial.z) > tol * 2) return
      // Snap only near a wall, corner or jamb. Additional zoom keeps free measurement precise.
      let nearest = tol
      for (const wall of a.walls) {
        const along = wall.axis === 'x' ? initial.x : initial.z
        const o = wall.opening
        const stops = [wall.lo, wall.hi, ...(o ? [o.at - o.span / 2, o.at + o.span / 2] : [])]
        const snap = stops.find((t) => Math.abs(t - along) < tol)
        const v = wallPoint(wall, snap ?? limit(along, wall.lo, wall.hi))
        const distance = Math.hypot(v.x - initial.x, v.z - initial.z)
        if (distance < nearest) {
          nearest = distance
          Object.assign(p, v)
        }
      }
      place((old) => (old.length === 1 ? [...old, p] : [p]))
    } else {
      const r = a.rooms.find((r) => inRect(r, initial))
      select(press.pick ?? (r ? { what: 'room', id: r.id } : undefined))
    }
  }
  useEffect(() => {
    const viewport = frame.current!
    const change = (e: WheelEvent) => {
      e.preventDefault()
      if (!fingers.current.size)
        zoomAt(camera.current.zoom * Math.exp(-e.deltaY * 0.0025), coord(e.clientX, e.clientY))
    }
    const observer =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => align(camera.current)) : undefined
    observer?.observe(viewport)
    viewport.addEventListener('wheel', change, { passive: false })
    return () => {
      viewport.removeEventListener('wheel', change)
      observer?.disconnect()
    }
  }, [])
  const [p, q] = points
  const center = p && q ? { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 } : undefined
  return (
    <div
      ref={frame}
      className="st-board"
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div
        className="st-plan"
        ref={sheet}
        style={{
          transform: 'translate(' + transform.x + 'px,' + transform.y + 'px) scale(' + transform.zoom + ')',
        }}
      >
        <img draggable={false} alt={l('可布置平面图', '家具配置図', 'Editable plan')} src={src} />
        <svg viewBox="0 0 520 520">
          <g transform={'translate(' + left + ' ' + top + ') scale(' + scale + ')'}>
            {a.walls.map((w) => {
              const p = wallPoint(w, w.lo),
                q = wallPoint(w, w.hi)
              return (
                <line
                  key={w.id}
                  x1={p.x}
                  y1={p.z}
                  x2={q.x}
                  y2={q.z}
                  stroke={focus?.what === 'wall' && focus.id === w.id ? '#159d7d' : 'transparent'}
                  strokeWidth={0.2}
                  data-hit="wall"
                  data-id={w.id}
                />
              )
            })}
            {s.items
              .slice()
              .sort((a, b) => Number(b.kind === 'rug') - Number(a.kind === 'rug'))
              .map((v) => {
                const { w, d } = dimensions(v),
                  active = focus?.what === 'piece' && focus.id === v.id
                const bad = clash(a, s.items, v)
                const line = bad ? '#b23f22' : active ? '#008e68' : '#695942'
                const lead = cable(a, v, s.items)
                return (
                  <g key={v.id}>
                    {lead && (
                      <line
                        x1={v.x}
                        y1={v.z}
                        x2={lead.p.x}
                        y2={lead.p.z}
                        stroke={lead.cross || lead.reach < lead.length ? '#c34e32' : '#26473e'}
                        strokeWidth=".036"
                      />
                    )}
                    <g
                      transform={'translate(' + v.x + ' ' + v.z + ') rotate(' + -v.turn * 90 + ')'}
                      data-hit="piece"
                      data-id={v.id}
                    >
                      <rect
                        x={-Math.max(0.35, w) / 2}
                        y={-Math.max(0.35, d) / 2}
                        width={Math.max(0.35, w)}
                        height={Math.max(0.35, d)}
                        fill="transparent"
                      />
                      <rect
                        x={-w / 2}
                        y={-d / 2}
                        width={w}
                        height={d}
                        rx={v.kind === 'lamp' || v.kind === 'plant' ? w / 2 : 0.055}
                        fill={v.kind === 'plant' ? '#769559' : palette[v.finish]}
                        stroke={line}
                        strokeWidth={active ? 0.064 : 0.025}
                      />
                      {v.kind === 'bed' && (
                        <>
                          <rect
                            x={-w / 2 + 0.035}
                            y={-0.23 * d}
                            width={w - 0.07}
                            height={d * 0.7}
                            rx=".04"
                            fill="#95b9ae"
                          />
                          <rect
                            x={-w * 0.4}
                            y={-0.458 * d}
                            width={w * 0.8}
                            height={0.33}
                            rx=".09"
                            fill="#fffbee"
                          />
                        </>
                      )}
                      {v.kind === 'sofa' && (
                        <path
                          d={'M' + (-w / 2 + 0.1) + ',0.29 V-0.24 H' + (w / 2 - 0.1) + ' V0.29'}
                          stroke="#ffffff8a"
                          strokeWidth={0.12}
                          fill="none"
                        />
                      )}
                      {v.kind === 'lamp' && v.light && <circle r=".22" fill="#f6c24375" />}
                    </g>
                  </g>
                )
              })}
            {s.showSockets &&
              a.outlets.map((o) => (
                <g key={o.id} data-hit="outlet" data-id={o.id}>
                  <circle cx={o.x} cy={o.z} r=".21" fill="#ffcc5c" />
                  <text x={o.x} y={o.z + 0.088} textAnchor="middle" fontSize={0.27} fill="#263833">
                    {o.id + 1}
                  </text>
                </g>
              ))}
            {s.showSizes &&
              a.walls.map((w) => {
                if ((w.a !== s.room && w.b !== s.room) || w.hi - w.lo < 1) return null
                const point = wallPoint(w, (w.lo + w.hi) / 2, 0.26)
                return (
                  <g
                    key={w.id}
                    data-hit="wall"
                    data-id={w.id}
                    transform={
                      'translate(' +
                      point.x +
                      ' ' +
                      point.z +
                      ') rotate(' +
                      (w.axis === 'z' ? -90 : 0) +
                      ')'
                    }
                  >
                    <rect x={-0.52} y={-0.17} width={1.04} height={0.34} rx={0.06} fill="#133d35" />
                    <text textAnchor="middle" y={0.087} fontSize={0.24} fill="white">
                      {metres(w.hi - w.lo)}
                    </text>
                  </g>
                )
              })}
            {measuring && (
              <>
                {p && q && (
                  <line
                    x1={p.x}
                    y1={p.z}
                    x2={q.x}
                    y2={q.z}
                    stroke="#dc5425"
                    strokeWidth=".039"
                    strokeDasharray=".18 .065"
                  />
                )}
                {points.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.z}
                    r=".09"
                    stroke="#fff"
                    strokeWidth=".026"
                    fill="#bf4124"
                  />
                ))}
                {center && p && q && (
                  <g transform={'translate(' + center.x + ' ' + center.z + ')'}>
                    <rect x={-0.6} y={-0.225} width={1.2} height={0.45} rx={0.065} fill="#bf4124" />
                    <text textAnchor="middle" y={0.1} fontSize=".28" fill="white">
                      {metres(Math.hypot(p.x - q.x, p.z - q.z))}
                    </text>
                  </g>
                )}
              </>
            )}
          </g>
        </svg>
      </div>
      <div className="st-cam">
        <button
          type="button"
          aria-label={l('放大', '拡大', 'Zoom in')}
          disabled={transform.zoom >= 5}
          onClick={() => zoomAt(transform.zoom * 1.45)}
        >
          <Plus size={17} />
        </button>
        <button
          type="button"
          aria-label={l('缩小', '縮小', 'Zoom out')}
          disabled={transform.zoom <= 1}
          onClick={() => zoomAt(transform.zoom / 1.45)}
        >
          <Minus size={17} />
        </button>
        <button
          type="button"
          aria-label={l('视角复位', '視点を戻す', 'Reset view')}
          onClick={() => zoomAt(1)}
        >
          <Scan size={17} />
        </button>
      </div>
      {measuring && (
        <output className="st-reading" aria-live="polite">
          {p && q
            ? metres(Math.hypot(p.x - q.x, p.z - q.z))
            : p
              ? l('点终点', '終点をタップ', 'Tap end')
              : l('点起点', '始点をタップ', 'Tap start')}
        </output>
      )}
      <button
        type="button"
        aria-pressed={measuring}
        className="st-measure"
        onClick={() => {
          measure(!measuring)
          place([])
        }}
      >
        <Ruler size={16} />
        {measuring
          ? p && !q
            ? l('点终点', '終点をタップ', 'Tap end')
            : l('结束测量', '測定終了', 'Done')
          : l('量两点', '2点間の距離', 'Measure')}
      </button>
    </div>
  )
}
