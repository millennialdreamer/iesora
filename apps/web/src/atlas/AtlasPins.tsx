import { useState } from 'react'
import type L from 'leaflet'
import {
  ChevronRight,
  Footprints,
  GraduationCap,
  Heart,
  Hospital,
  Pill,
  ShieldCheck,
  ShoppingBasket,
  Store,
  TrainFront,
  WashingMachine,
  X,
} from 'lucide-react'
import { kindText, placePins, yen, type PlaceKind, type AtlasFrame, type MapRect } from '@iesora/shared'
type Frame = AtlasFrame
type Home = Frame['homes'][number]
type Props = {
  frame: Frame
  view: { map: L.Map; size: L.Point }
  select: (id: string) => void
  explore: (points: Home[]) => void
  detail: boolean
  areaPrompt: boolean
}
const shopIcons: Record<PlaceKind, typeof Store> = {
  convenience: Store,
  supermarket: ShoppingBasket,
  pharmacy: Pill,
  laundry: WashingMachine,
  hospital: Hospital,
  police: ShieldCheck,
}
const overlaps = (a: MapRect, b: MapRect, gap = 4) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y
const middle = (val: number, max: number, span: number) =>
  Math.max(4, Math.min(val - span / 2, max - span - 4))
const extent = (s: string, px: number) =>
  Math.ceil([...s].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : 0.62), 0) * px)

export function AtlasPins({ frame, view, select, explore, detail, areaPrompt }: Props) {
  const { lang, mode, initialMax, selected, school } = frame
  const zh = lang === 'zh',
    ja = lang === 'ja'
  const [cluster, choose] = useState<string[]>()
  const {
    map,
    size: { x: w, y: h },
  } = view
  const narrow = w < 560
  const project = (s: { lat: number; lng: number }) => map.latLngToContainerPoint(s)
  const inside = (p: L.Point) => p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h
  const occupied: MapRect[] = [
    { x: 8, y: 6, w: detail ? (narrow ? 90 : 110) : narrow ? 300 : 405, h: narrow ? 43 : 66 },
    { x: w - (narrow ? 54 : 70), y: 0, w: 68, h: narrow ? 55 : 72 },
    { x: w - (narrow ? 53 : 74), y: h - (narrow ? 74 : 206), w: 74, h: narrow ? 74 : 206 },
    { x: 0, y: h - 25, w, h: 25 },
  ]
  if (!detail)
    occupied.push(
      narrow
        ? { x: 10, y: h - 48, w: Math.min(w - 78, zh ? 176 : 195), h: 25 }
        : { x: 8, y: h - 64, w: 236, h: 32 },
    )
  if (areaPrompt) occupied.push({ x: w / 2 - 90, y: narrow ? 50 : w < 880 ? 67 : 6, w: 180, h: 46 })
  const free = (r: MapRect) =>
    r.x >= 3 &&
    r.x + r.w <= w - 3 &&
    r.y >= 3 &&
    r.y + r.h < h - 18 &&
    !occupied.some((o) => overlaps(r, o))
  const anchor = school && project(school)
  const shown = !!anchor && inside(anchor)
  let campus: MapRect | undefined
  if (anchor && shown && school) {
    const cw = Math.min(
      w - 16,
      Math.min(
        narrow ? 146 : 210,
        Math.max(narrow ? 86 : 115, extent(school.name, narrow ? 12 : 15) + (narrow ? 35 : 49)),
      ),
    )
    const ch = narrow ? 31 : 39
    const sx = middle(anchor.x, w, cw)
    const top = { x: sx, y: anchor.y - ch - 9, w: cw, h: ch }
    const other = { ...top, y: anchor.y + 10 }
    const display = free(top)
      ? top
      : free(other)
        ? other
        : {
            ...top,
            x: Math.max(6, Math.min(w - cw - 6, sx)),
            y: Math.min(h - ch - 26, Math.max(52, top.y)),
          }
    campus = display
    occupied.push(display)
  }
  // Keep the actual station dot visible. Text is optional if space runs out.
  const places = frame.station ? [frame.station, ...frame.stations] : frame.stations
  const stations = places
    .map((s) => ({ s, p: project(s) }))
    .filter(({ p }) => inside(p))
    .slice(0, narrow ? 5 : 12)
  const radius = narrow ? 8 : 11
  const stationRects = stations.map(({ p }) => ({
    x: p.x - radius,
    y: p.y - radius,
    w: 2 * radius,
    h: 2 * radius,
  }))
  const priceText = (p: Home) =>
    mode === 'monthly'
      ? yen(p.monthly)
      : p.initial !== undefined
        ? yen(p.initial)
        : zh
          ? '费用待确认'
          : ja
            ? '費用未定'
            : 'Pending'
  const suffix = mode === 'monthly' ? (zh ? '/月' : ja ? '/月' : '/mo') : ''
  const hint = (p: Home) => {
    if (p.initial === undefined)
      return mode === 'initial' ? '' : zh ? '入住费待确认' : ja ? '初期費用未定' : 'Move-in TBD'
    if (initialMax === undefined || p.initial <= initialMax) return ''
    const diff = yen(p.initial - initialMax)
    return zh ? '入住费超 ' + diff : ja ? '初期費用 +' + diff : 'Move-in +' + diff
  }
  const all = frame.homes.map((p) => {
    const { x, y } = project(p),
      extra = hint(p)
    const big = p.id === selected
    const font = narrow ? (big ? 13 : 12.5) : big ? 18 : 16
    const label = priceText(p)
    const wide =
      (label.startsWith('¥') ? Math.ceil(label.length * font * 0.555) : extent(label, font)) +
      extent(suffix, narrow ? 10 : 11) +
      (narrow ? 9 : 22) +
      (p.saved ? 15 : 0)
    return {
      p,
      id: p.id,
      x,
      y,
      extra,
      label,
      w: Math.min(
        w - 10,
        Math.max(narrow ? 73 : 94, wide, extent(extra, narrow ? 10 : 11) + (narrow ? 14 : 20)),
      ),
      h: extra ? (narrow ? 43 : 55) : big ? (narrow ? 34 : 44) : narrow ? 32 : 39,
    }
  })
  const inView = all.filter((p) => p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h)
  inView.sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
  const byId = new Map(all.map((p) => [p.id, p]))
  const pins = placePins(inView, w, h, [...occupied, ...stationRects]).map((placement) => {
    const a = byId.get(placement.id)!
    const rect = { x: placement.x, y: placement.y, w: a.w, h: a.h }
    occupied.push(rect)
    return { ...placement, rect, a }
  })
  const selectedAnchor = selected ? byId.get(selected) : undefined
  let duration: MapRect | undefined
  let time = ''
  let line: { a: L.Point; b: L.Point } | undefined
  if (
    anchor &&
    shown &&
    selectedAnchor &&
    selectedAnchor.p.minutes !== undefined &&
    inside(project(selectedAnchor.p))
  ) {
    const a = project(selectedAnchor.p),
      b = anchor
    if (a.distanceTo(b) > 12) line = { a, b }
    const min = selectedAnchor.p.minutes
    const rail = selectedAnchor.p.changes !== undefined
    time = rail
      ? zh
        ? '坐车约 ' + min + ' 分钟'
        : ja
          ? '電車約 ' + min + ' 分'
          : '~' + min + ' min by train'
      : zh
        ? '步行估算 ' + min + ' 分钟'
        : ja
          ? '徒歩約 ' + min + ' 分'
          : '~' + min + ' min walk'
    const tw = extent(time, narrow ? 11.5 : 14) + (narrow ? 32 : 41),
      th = narrow ? 25 : 32
    for (const dy of narrow
      ? [22, -22, 0, 42, -42, 46, -46, 52, -52, 60, -60, 78, -78]
      : [0, 29, -29, 50, -50]) {
      const rect = { x: middle((a.x + b.x) / 2, w, tw), y: (a.y + b.y) / 2 + dy - th / 2, w: tw, h: th }
      if (free(rect) && !stationRects.some((r) => overlaps(r, rect, 1))) {
        duration = rect
        occupied.push(rect)
        break
      }
    }
  }
  const stationMarks = stations.map(({ s, p }, idx) => {
    const highlight = frame.station?.id === s.id
    const title = s.name + (zh && !s.name.endsWith('站') ? '站' : ja && !s.name.endsWith('駅') ? '駅' : '')
    const sw = extent(title, narrow ? (zh || ja ? 9.5 : 10) : 13) + (narrow ? (zh || ja ? 16 : 18) : 27),
      sh = narrow ? 17 : 23
    const sx = narrow ? 8 : 11
    const left = { x: p.x - sw + sx, y: p.y - sh / 2, w: sw, h: sh },
      right = { ...left, x: p.x - sx }
    const icon = { x: p.x - sx, y: p.y - sh / 2, w: sx * 2, h: sh }
    const above = { x: middle(p.x, w, sw), y: p.y - sh - 11, w: sw, h: sh }
    const below = { ...above, y: p.y + 11 }
    const offset = [above, below].find(free)
    const iconClear =
      icon.x >= 1 &&
      icon.y >= 1 &&
      icon.x + icon.w <= w - 1 &&
      icon.y + icon.h <= h - 18 &&
      !occupied.some((r) => overlaps(icon, r, 0))
    const fit = free(left) ? left : free(right) ? right : iconClear ? icon : null
    if (!fit) return null
    occupied.push(fit)
    if (fit === icon && offset) occupied.push(offset)
    return (
      <span
        className={'am-station' + (highlight ? ' focus' : '')}
        key={s.id}
        title={title}
        style={{
          left: fit.x,
          top: fit.y,
          width: fit.w,
          height: sh,
          flexDirection: fit === right ? 'row-reverse' : 'row',
        }}
      >
        {fit !== icon ? (
          <span>{title}</span>
        ) : offset ? (
          <span
            style={{
              position: 'absolute',
              textAlign: 'center',
              width: offset.w,
              left: offset.x - fit.x,
              top: offset.y - fit.y,
            }}
          >
            {title}
          </span>
        ) : null}
        <i style={{ background: highlight ? '#0b655a' : ['#945f43', '#26778d', '#57804c'][idx % 3] }}>
          <TrainFront />
        </i>
      </span>
    )
  })
  const shops = (frame.places ?? []).flatMap((s, i) => {
    const p = project(s),
      r = narrow ? 10 : 12
    const rect = { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }
    if (!inside(p) || occupied.some((o) => overlaps(o, rect, 0))) return []
    occupied.push(rect)
    const Icon = shopIcons[s.kind]
    const title =
      (s.name || kindText(s.kind, lang)) +
      ' · ' +
      (zh ? '走 ' + s.walkMin + ' 分' : ja ? '徒歩' + s.walkMin + '分' : s.walkMin + ' min')
    return [
      <span
        key={i}
        className={'am-shop ' + s.kind}
        role="img"
        aria-label={title}
        title={title}
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
      >
        <Icon />
      </span>,
    ]
  })
  const group = cluster?.flatMap((id) => byId.get(id)?.p ?? []) ?? []
  const clustered = group.length > 1
  const close = () => choose(undefined)
  const choosePin = (id: string, ids: string[]) => {
    if (ids.length > 1) choose(ids)
    else {
      close()
      select(id)
    }
  }
  return (
    <>
      <div className="am-overlay">
        <svg aria-hidden="true" className="am-lines" width={w} height={h}>
          {line && (
            <>
              <line
                x1={line.a.x}
                y1={line.a.y}
                x2={line.b.x}
                y2={line.b.y}
                stroke="white"
                strokeWidth="5.6"
              />
              <line
                x1={line.a.x}
                y1={line.a.y}
                x2={line.b.x}
                y2={line.b.y}
                stroke="#0d7264"
                strokeWidth={narrow ? '2.6' : '3.7'}
                strokeLinecap="round"
                strokeDasharray={narrow ? '2 6' : '3 9'}
              />
            </>
          )}
          {pins.map(({ id, rect, a }) => (
            <g key={id}>
              <line
                x1={a.x}
                y1={a.y}
                x2={rect.x + rect.w / 2}
                y2={rect.y + rect.h / 2}
                stroke="white"
                strokeWidth="4.5"
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={rect.x + rect.w / 2}
                y2={rect.y + rect.h / 2}
                stroke={id === selected ? '#d64b27' : '#3a5159'}
                strokeWidth="2"
              />
              {id === selected && <circle cx={a.x} cy={a.y} r="10" fill="#d64b273d" />}
              <circle
                cx={a.x}
                cy={a.y}
                r={id === selected ? 5 : 4}
                fill={id === selected ? '#de4d27' : '#1d3747'}
                stroke="#fff"
                strokeWidth="2"
              />
            </g>
          ))}
          {shown && (
            <>
              <circle cx={anchor.x} cy={anchor.y} r="11" fill="#0d726433" />
              <circle cx={anchor.x} cy={anchor.y} r={5} fill="#0b594e" stroke="#fff" strokeWidth="2" />
            </>
          )}
        </svg>
        {stationMarks}
        {shops}
        {campus && school && (
          <div
            className="am-campus"
            style={{ left: campus.x, top: campus.y, width: campus.w, height: campus.h }}
            title={school.name}
          >
            <GraduationCap size={narrow ? 15 : 18} />
            <b>{school.name}</b>
          </div>
        )}
        {duration && (
          <span
            className="am-walk"
            style={{ left: duration.x, top: duration.y, width: duration.w, height: duration.h }}
          >
            {selectedAnchor?.p.changes !== undefined ? (
              <TrainFront size={narrow ? 13 : 16} />
            ) : (
              <Footprints size={narrow ? 13 : 16} />
            )}
            {time}
          </span>
        )}
        {pins.map(({ rect, a, id, ids }) => {
          const label = a.p.name + ' · ' + a.label + suffix + ' ' + a.extra
          const many = ids.length > 1
          const content = (
            <>
              {a.p.fresh && !a.p.seen && !many && <b>{zh ? '新' : ja ? '新着' : 'New'}</b>}
              <span>
                {a.p.saved && <Heart size={12} fill="currentColor" />}
                {a.label}
                <em>{suffix}</em>
              </span>
              {a.extra && <small>{a.extra}</small>}
              {many && <i>+{ids.length - 1}</i>}
            </>
          )
          const props = {
            className:
              'am-pin' +
              (id === selected ? ' is-picked' : '') +
              (a.extra ? ' extra' : '') +
              (a.p.seen ? ' seen' : ''),
            style: { left: rect.x, top: rect.y, width: rect.w, height: rect.h },
            title: label,
          }
          return detail && !many ? (
            <span key={id} {...props}>
              {content}
            </span>
          ) : (
            <button
              key={id}
              {...props}
              type="button"
              data-home={id}
              aria-label={(many ? ids.length + ' · ' : '') + label}
              aria-pressed={id === selected}
              onClick={() => choosePin(id, ids)}
            >
              {content}
            </button>
          )
        })}
      </div>
      {clustered && (
        <div className="am-cluster-back" onClick={close}>
          <section
            role="dialog"
            aria-label={zh ? '同一区域房源' : ja ? '周辺の物件' : 'Homes here'}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close()
            }}
          >
            <header>
              <b>
                {zh ? '附近房源' : ja ? '周辺の物件' : 'Nearby homes'} · {group.length}
              </b>
              <button onClick={close} aria-label={zh ? '关闭' : ja ? '閉じる' : 'Close'}>
                <X size={18} />
              </button>
            </header>
            {group.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  close()
                  select(p.id)
                }}
              >
                <span>{p.name}</span>
                <b>
                  {priceText(p)}
                  {suffix}
                </b>
                <ChevronRight size={15} />
              </button>
            ))}
            {group.some((p) => p.lat !== group[0]?.lat || p.lng !== group[0]?.lng) && (
              <button
                className="am-enlarge"
                onClick={() => {
                  explore(group)
                  close()
                }}
              >
                {zh ? '放大此处' : ja ? 'この周辺を拡大' : 'Zoom here'}
              </button>
            )}
          </section>
        </div>
      )}
    </>
  )
}
