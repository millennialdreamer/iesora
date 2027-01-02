import type { Lang } from '../domain.js'
import { pick } from '../finderText.js'
import {
  atCentre,
  limit,
  metres,
  occupiable,
  roomLabel,
  solidRuns,
  wallPoint,
  type Apartment,
  type Point,
} from './plan.js'
import { daylight, rad, solarRay, type CurtainMap } from './light.js'

export type PlanStyle = {
  lang?: Lang
  compact?: boolean
  hour?: number
  month?: number
  wire?: boolean
  night?: boolean
  curtains?: CurtainMap
  overcast?: boolean
  selectedRoom?: number
}
/** The same transform is used when dragging in the plan. */
export function drawingFrame(a: Apartment, compact = false) {
  const size = compact ? 476 : 388
  const scale = Math.min(size / a.width, size / (a.depth + a.balcony))
  const left = (520 - a.width * scale) / 2,
    top = (520 - (a.depth + a.balcony) * scale) / 2
  return { left, top, scale }
}
const fmt = (n: number) => Math.round(n * 100) / 100
/** Only numerical geometry and static translations are inserted into this XML. Never interpolate listing copy. */
export function planDrawing(a: Apartment, o: PlanStyle = {}) {
  const { lang = 'zh', compact = false, hour, month = 4, night = false, wire = false } = o
  const l = pick(lang)
  const { left, top, scale: s } = drawingFrame(a, compact)
  const x = (v: number) => fmt(left + v * s),
    y = (v: number) => fmt(top + v * s)
  const xy = (p: Point) => x(p.x) + ',' + y(p.z)
  const ink = night ? '#e2e9e7' : '#1c4038',
    muted = night ? '#a3b8b5' : '#5b756e',
    warm = night ? '#423b32' : '#f7efdc'
  const teal = night ? '#78dabc' : '#14866e',
    paper = night ? '#1b2c2b' : '#fbfcf8'
  const svg: string[] = []
  const line = (p: string, q: string, sw = 1, color = muted, opts = '') =>
    svg.push(
      `<path d="M${p} L${q}" stroke="${color}" stroke-width="${sw}" stroke-linecap="square" ${opts}/>`,
    )
  const caption = (cx: number, cy: number, v: string, f = 15, color = ink, strong = 500, turn = 0) =>
    svg.push(
      `<text x="${cx}" y="${cy}" fill="${color}" font-family="sans-serif" font-size="${f}" font-weight="${strong}" text-anchor="middle" transform="rotate(${turn} ${cx} ${cy})">${v}</text>`,
    )
  const rect = (
    a: number,
    b: number,
    w: number,
    h: number,
    fill: string,
    stroke = 'none',
    rx = 0,
    sw = 1.3,
  ) =>
    svg.push(
      `<rect x="${a}" y="${b}" width="${fmt(w)}" height="${fmt(h)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    )
  if (!wire) rect(0, 0, 520, 520, paper, 'none', 20)
  if (a.balcony) {
    rect(left, y(a.depth), a.width * s, a.balcony * s, night ? '#283d3b' : '#e7eee6', muted)
    for (let dx = 0.13; dx < a.width; dx += 0.22)
      line(x(dx) + ',' + y(a.depth + a.balcony - 0.09), x(dx) + ',' + y(a.depth + a.balcony), 1.3)
    if (!compact) caption(260, y(a.depth + 0.59), l('阳台', 'バルコニー', 'Balcony'), 15, muted)
  }
  for (const r of a.rooms) {
    const fill =
      r.id === o.selectedRoom
        ? night
          ? '#506463'
          : '#cfeadd'
        : r.kind === 'bath' || r.kind === 'wc'
          ? night
            ? '#28444b'
            : '#dfedee'
          : occupiable(r)
            ? warm
            : night
              ? '#35413e'
              : '#ecede3'
    rect(x(r.x), y(r.z), r.w * s + 0.2, r.d * s + 0.2, fill)
    if (occupiable(r) && !compact && !wire)
      for (let i = 0.22; i < r.d; i += 0.22)
        line(
          x(r.x) + ',' + y(r.z + i),
          x(r.x + r.w) + ',' + y(r.z + i),
          0.65,
          night ? '#51493f' : '#ece0c9',
        )
  }
  if (hour != null && !o.overcast) {
    const ray = solarRay(a, hour, month)
    const low = ray.height < 18
    for (const patch of daylight(a, hour, month, o.curtains))
      svg.push(
        `<polygon points="${patch.points.map(xy).join(' ')}" fill="${low ? '#ffab4c' : '#ffd15a'}" opacity="0.82"/>`,
      )
    if (ray.height > 0 && !compact && a.direction != null) {
      const ux = 260 + ray.x * 230,
        uy = 260 + ray.z * 230
      svg.push(`<circle cx="${ux}" cy="${uy}" r="15" fill="#ffc042"/>`)
      for (let i = 0; i < 8; i++) {
        const dx = Math.sin((i * Math.PI) / 4),
          dy = Math.cos((i * Math.PI) / 4)
        line(ux + dx * 19 + ',' + (uy + dy * 19), ux + dx * 23 + ',' + (uy + dy * 23), 2.6, '#e89e21')
      }
    }
  }
  for (const f of a.fixtures) {
    const X = x(f.x),
      Y = y(f.z),
      w = s * f.w,
      d = s * f.d
    if (f.kind === 'column') {
      rect(X, Y, w, d, ink)
      continue
    }
    rect(X, Y, w, d, paper, muted, f.kind === 'counter' ? 1 : f.kind === 'wc' ? w / 2 : 5)
    if (f.kind === 'tub') rect(X + 3, Y + 3, w - 6, d - 6, night ? '#3f6368' : '#d7ecee', muted, 5, 1)
    if (f.kind === 'wc') rect(X - 2, Y, w + 4, d * 0.28, paper, muted, 2)
    if (f.kind === 'counter') {
      rect(X + w * 0.13, Y + d * 0.07, w * 0.74, d * 0.34, night ? '#334846' : '#d8e4df', muted, 3)
      for (const dz of [0.62, 0.82])
        svg.push(
          `<circle cx="${X + w / 2}" cy="${Y + d * dz}" r="${Math.min(w * 0.27, d * 0.083)}" fill="none" stroke="${ink}" stroke-width="1.2"/>`,
        )
    }
  }
  for (const w of a.walls) {
    const pos = (t: number, k = 0) => xy(wallPoint(w, t, k))
    const width = w.b == null ? 6 : 3.8
    for (const [from, to] of solidRuns(w)) line(pos(from), pos(to), width, ink)
    const g = w.opening
    if (!g) continue
    const b = g.at - g.span / 2,
      e = b + g.span
    if (g.kind === 'window') {
      for (const h of [-0.045, 0.045]) line(pos(b, h), pos(e, h), 2.2, teal)
      line(pos(g.at, -0.065), pos(g.at, 0.065), 2.2, teal)
    } else if (g.kind === 'door' || g.kind === 'entry') {
      const clockwise = (w.axis === 'x' ? 1 : -1) * w.inside === 1 ? 1 : 0
      const r = fmt(g.span * s)
      svg.push(
        `<path d="M${pos(e)} A${r} ${r} 0 0 ${clockwise} ${pos(b, g.span)}" fill="none" stroke="${muted}" stroke-width="1.05" stroke-dasharray="3 2"/>`,
      )
      line(pos(b), pos(b, g.span), 1.8, muted)
      if (g.kind === 'entry' && !compact && !wire) {
        const c = x(g.at),
          t = y(0)
        svg.push(`<path d="M${c - 7} ${t - 16} h14 l-7 10Z" fill="${teal}"/>`)
      }
    }
  }
  if (!compact) {
    for (const r of a.rooms) {
      const c = atCentre(r),
        cx = x(c.x),
        cy = y(c.z)
      if (
        wire ||
        r.w * s < 48 ||
        r.d * s < 32 ||
        (!occupiable(r) && r.kind !== 'kitchen' && r.kind !== 'entry')
      )
        continue
      const label = roomLabel(r, lang)
      const fs = Math.min(20, limit((r.w * s) / Math.max(3, label.length * 0.65), 11, 19))
      const area = occupiable(r) && r.d * s > 76 && r.w * s > 70
      caption(cx, cy + (area ? -3 : 6), label, fs, ink, 650)
      if (area) caption(cx, cy + 18, fmt(r.w * r.d).toFixed(1) + ' m²', Math.min(fs, 15), ink)
    }
    for (const p of a.outlets) {
      const cx = x(p.x),
        cy = y(p.z)
      rect(cx - 5, cy - 4, 10, 8, paper, teal, 1, 1.4)
      line(cx - 1.6 + ',' + (cy - 1.5), cx - 1.6 + ',' + (cy + 1.5), 1.1, teal)
      line(cx + 1.6 + ',' + (cy - 1.5), cx + 1.6 + ',' + (cy + 1.5), 1.1, teal)
    }
    if (a.direction !== undefined && !wire) {
      const deg = 180 - a.direction
      const theta = deg * rad
      svg.push(
        `<g transform="translate(481 42) rotate(${deg})"><circle r="15" cx="0" cy="0" fill="none" stroke="${muted}"/><path d="M0 -14L6 10L0 6L-6 10Z" fill="${ink}"/></g>`,
      )
      caption(fmt(481 + Math.sin(theta) * 25), fmt(47 - Math.cos(theta) * 25), 'N', 14, ink, 700)
    }
    const X = left - 23,
      Y = top - 29,
      x2 = x(a.width),
      y2 = y(a.depth)
    for (const h of [left, x2]) line(h + ',' + (Y - 5), h + ',' + (Y + 5))
    for (const k of [top, y2]) line(X - 5 + ',' + k, X + 5 + ',' + k)
    line(left + ',' + Y, x2 + ',' + Y)
    line(X + ',' + top, X + ',' + y2)
    rect(218, Y - 11, 84, 22, paper)
    caption(260, Y + 5, metres(a.width), 16, ink, 570)
    const mid = (top + y2) / 2
    rect(X - 11, mid - 42, 22, 84, paper)
    caption(X + 5, mid, metres(a.depth), 16, ink, 570, -90)
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520">' + svg.join('') + '</svg>'
}
