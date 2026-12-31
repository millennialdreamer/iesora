import { codeOf, lineSign, ownerOf, ownerSign, signImage } from './signs'
import type { LitEdge } from './reach'
import type { Result } from './want'
import {
  COLS,
  groundOf,
  insideArea,
  METRES,
  metresTo,
  ROWS,
  TILE,
  toXY,
  world,
  type GroundLayer,
  type XY,
} from './world'

/** Everything the picture needs to know about colour, so each appearance has its own city. */
export type Ink = {
  night: boolean
  land: string
  water: string
  park: string
  road: string
  rail: string
  border: string
  name: string
  halo: string
  /** A home that fits, the hot centre of its light, and one that nearly fits. */
  lit: string
  /** Homes that do not fit. */
  off: string
  /** The look's own strong colour. */
  accent: string
  core: string
  near: string
  out: string
  tag: string
  tagInk: string
  panel: string
  ink: string
  river: string
  green: string
  font: string
  number: string
}
export type Hit = { x: number; y: number; area?: number } & (
  | { kind: 'home'; id: number }
  | { kind: 'stop'; id: number }
  | { kind: 'line'; line: number }
  | { kind: 'area'; id: number }
  | { kind: 'none' }
)
export type Aura =
  'sea' | 'river' | 'park' | 'campus' | 'hospital' | 'road' | 'rail' | 'tower' | 'skytree' | 'fuji'
export type Way = { x: number; y: number; stops: { x: number; y: number }[]; edges: number[]; to?: XY }
type View = { cx: number; cy: number; scale: number }
type Box = [x: number, y: number, w: number, h: number]
export type Handlers = {
  tap: (hit: Hit, at: XY) => void
  spot: (hit: Hit, at: XY) => void
  /** Tapped twice on a home. */
  enter: (id: number) => void
  hover: (hit: Hit | undefined) => void
  move: () => void
}
const WIDE = COLS * TILE,
  HIGH = ROWS * TILE
/** Pixels for each unit at zoom 12. */
export const Z12 = 0.125
export const zoomOf = (scale: number) => 12 + Math.log2(scale / Z12)
const towers: [Aura, XY][] = [
  ['tower', toXY(35.6586, 139.7454)],
  ['skytree', toXY(35.7101, 139.8107)],
]
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const ease = (k: number) => 1 - (1 - k) ** 3
const paths = new Map<string, Path2D>()
/** One tile of one layer as a drawing path, made when it first comes into view. */
function shape(layer: GroundLayer, tile: number, closed: boolean) {
  const key = layer + tile
  let p = paths.get(key)
  if (!p) {
    p = new Path2D()
    for (const group of groundOf(layer, tile))
      for (const line of group) {
        line.forEach(([x, y], i) => (i ? p!.lineTo(x, y) : p!.moveTo(x, y)))
        if (closed) p.closePath()
      }
    paths.set(key, p)
  }
  return p
}
type Track = { path: Path2D; at: number[]; length: number }
let tracks: Track[] | undefined
function track(i: number) {
  tracks ??= world().edges.map(({ path }) => {
    const p = new Path2D(),
      at: number[] = [0]
    path.forEach(([x, y], n) => {
      if (!n) return p.moveTo(x, y)
      p.lineTo(x, y)
      at.push(at[n - 1]! + Math.hypot(x - path[n - 1]![0], y - path[n - 1]![1]))
    })
    return { path: p, at, length: at.at(-1)! }
  })
  return tracks[i]!
}
/** A point part of the way along a stretch of track. */
function along(edge: number, k: number): XY {
  const { at, length } = track(edge),
    { path } = world().edges[edge]!
  const d = clamp(k, 0, 1) * length
  let i = 1
  while (i < at.length - 1 && at[i]! < d) i++
  const a = path[i - 1]!,
    b = path[i]!,
    q = (d - at[i - 1]!) / (at[i]! - at[i - 1]! || 1)
  return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
}
/** Lines that run between the same two stations are drawn next to each other, not on top. */
let lanes: number[] | undefined
const moved = new Map<string, Path2D>()
function beside(i: number, z: number, wide: number) {
  const { edges } = world()
  if (!lanes) {
    const by = new Map<string, number[]>()
    edges.forEach((e, n) => {
      const k = e.a + '-' + e.b
      by.set(k, [...(by.get(k) ?? []), n])
    })
    lanes = edges.map((e, n) => {
      const all = by.get(e.a + '-' + e.b)!
      return all.indexOf(n) - (all.length - 1) / 2
    })
  }
  const lane = lanes[i]!
  // Further in, the real tracks are far enough apart.
  if (!lane || z > 14.2) return track(i).path
  const step = Math.round(z * 4),
    key = i + ':' + step
  let p = moved.get(key)
  if (p) return p
  p = new Path2D()
  const { path } = edges[i]!,
    by = lane * wide * 1.15
  path.forEach(([x, y], n) => {
    const a = path[Math.max(0, n - 1)]!,
      b = path[Math.min(path.length - 1, n + 1)]!,
      d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      u = x - ((b[1] - a[1]) / d) * by,
      v = y + ((b[0] - a[0]) / d) * by
    if (n) p!.lineTo(u, v)
    else p!.moveTo(u, v)
  })
  if (moved.size > 4000) moved.clear()
  moved.set(key, p)
  return p
}
const CELL = 128
let grid: Map<number, number[]> | undefined
const cellOf = (x: number, y: number) => Math.floor(x / CELL) * 1000 + Math.floor(y / CELL)
function homesNear(x: number, y: number, r: number) {
  if (!grid) {
    grid = new Map()
    for (const h of world().homes) {
      const c = cellOf(h.x, h.y)
      grid.get(c)?.push(h.id) ?? grid.set(c, [h.id])
    }
  }
  const out: number[] = []
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++)
      out.push(...(grid.get(i * 1000 + j) ?? []))
  return out
}

/** A map printed under the lights that follows the same view. */
export type Sheet = { view: (v: View) => void; resize: () => void }
export class Stage {
  view: View = { cx: 0, cy: 0, scale: Z12 }
  /** Room taken by panels, so things are brought into the part that shows. */
  pad = { top: 0, right: 0, bottom: 0, left: 0 }
  private w = 0
  private h = 0
  private dpr = 1
  private base: HTMLCanvasElement
  private fx: HTMLCanvasElement
  private top: HTMLCanvasElement
  private drawn: View = { cx: 0, cy: 0, scale: 1 }
  private margin = 0.18
  private frame = 0
  private stale = { base: true, top: true, fx: true }
  private settle = 0
  private lastFx = 0
  private ink!: Ink
  private lamp = {
    lit: document.createElement('canvas'),
    near: document.createElement('canvas'),
    off: document.createElement('canvas'),
    litFar: document.createElement('canvas'),
    nearFar: document.createElement('canvas'),
  }
  private under: Sheet | undefined
  private litA: Float32Array
  private nearA: Float32Array
  private litB: Float32Array
  private nearB: Float32Array
  private delay: Float32Array
  private changed = 0
  private busy = 0
  private lit = 9000
  private wasLit = 9000
  private filtering = false
  private edges: (LitEdge & { dest: number })[] = []
  private wave = 0
  private waveMax = 30
  private lines = new Set<number>()
  private chosen: number[] = []
  private counts: Int32Array | undefined
  private aura = new Map<Aura, { on: boolean; k: number }>()
  private ghosts: number[] = []
  private hot: number | undefined
  private hotArea: number | undefined
  private hotLine: number | undefined
  private picked: number | undefined
  private way: Way[] = []
  private order: number[] = []
  private tagged: { id: number; box: Box }[] = []
  private anchors = new Map<HTMLElement, XY>()
  private flight: { from: View; to: View; t0: number; ms: number } | undefined
  private slide: { vx: number; vy: number } | undefined
  private still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  private off: (() => void)[] = []
  private text = {
    price: (_: number) => '',
    area: (_: number) => '',
    stop: (_: number) => '',
    note: (_: number) => '',
    fuji: '',
  }
  constructor(
    private host: HTMLElement,
    private on: Handlers,
  ) {
    const layer = (name: string) => {
      const c = document.createElement('canvas')
      c.className = 'cy-ink-' + name
      c.setAttribute('aria-hidden', 'true')
      host.append(c)
      return c
    }
    this.base = layer('base')
    this.fx = layer('fx')
    this.top = layer('top')
    const n = world().homes.length
    this.litA = new Float32Array(n)
    this.nearA = new Float32Array(n)
    this.litB = new Float32Array(n).fill(1)
    this.nearB = new Float32Array(n)
    this.delay = new Float32Array(n)
    if (typeof ResizeObserver !== 'undefined') {
      const size = new ResizeObserver(() => this.resize())
      size.observe(host)
      this.off.push(() => size.disconnect())
    }
    const seen = () => this.wake()
    document.addEventListener('visibilitychange', seen)
    this.off.push(() => document.removeEventListener('visibilitychange', seen))
    this.listen()
    this.resize()
  }
  destroy() {
    cancelAnimationFrame(this.frame)
    clearTimeout(this.settle)
    this.off.forEach((f) => f())
    this.base.remove()
    this.fx.remove()
    this.top.remove()
  }

  /** Streets and names come from another map once it has loaded. Until then the ground is drawn here. */
  setUnder(under: Sheet | undefined) {
    this.under = under
    under?.view(this.view)
    this.stale.base = true
    this.wake()
  }
  /* What to show */
  setInk(ink: Ink) {
    this.ink = ink
    this.lamps()
    this.stale = { base: true, top: true, fx: true }
    this.wake()
  }
  setText(text: Stage['text']) {
    this.text = text
    this.redraw()
  }
  /** Moves every light to its new state, in the order the change would reach it. */
  setResult(r: Result, how: { from?: XY; trips?: Float32Array; max?: number; filtering: boolean }) {
    const now = performance.now(),
      { homes } = world()
    this.wasLit = this.crowd(now)
    this.lit = r.lit
    this.filtering = how.filtering
    const speed = 1.6 / Math.max(this.view.scale, 0.02),
      from = how.from ?? [this.view.cx, this.view.cy]
    for (const h of homes) {
      const i = h.id,
        k = this.phase(i, now)
      this.litA[i] = this.litA[i]! + (this.litB[i]! - this.litA[i]!) * k
      this.nearA[i] = this.nearA[i]! + (this.nearB[i]! - this.nearA[i]!) * k
      const s = r.state[i]
      this.litB[i] = s === 2 ? 1 : 0
      this.nearB[i] = s === 1 ? 0.25 + 0.75 * r.glow[i]! : 0
      this.delay[i] = this.still
        ? 0
        : how.trips
          ? clamp((how.trips[i]! / (how.max || 30)) * 1100, 0, 1500)
          : clamp(Math.hypot(h.x - from[0], h.y - from[1]) / speed, 0, 520)
    }
    this.changed = now
    this.busy = now + (how.trips ? 1900 : 900)
    this.redraw()
  }
  setTrips(edges: Stage['edges'], max: number, replay: boolean) {
    if (!edges.length !== !this.edges.length) this.stale.base = true
    this.edges = edges.sort((a, b) => b.near - a.near)
    this.waveMax = max
    if (replay) this.wave = performance.now()
    this.redraw()
  }
  setLines(lines: number[]) {
    if (!lines.length !== !this.lines.size) this.stale.base = true
    this.lines = new Set(lines)
    this.redraw()
  }
  setAreas(chosen: number[], counts?: Int32Array) {
    this.chosen = chosen
    this.counts = counts
    this.redraw()
  }
  setAura(on: Aura[]) {
    for (const [k, a] of this.aura) a.on = on.includes(k)
    for (const k of on) if (!this.aura.has(k)) this.aura.set(k, { on: true, k: 0 })
    this.redraw()
  }
  /** Homes to point out for a moment: what a choice would add, or what one condition is holding back. */
  setGhosts(ids: number[]) {
    this.ghosts = ids
    this.redraw()
  }
  setHot(id: number | undefined) {
    if (id === this.hot) return
    this.hot = id
    this.redraw()
  }
  setPicked(id: number | undefined, way: Way[]) {
    this.picked = id
    this.way = way
    this.redraw()
  }
  setOrder(order: number[]) {
    this.order = order
    this.redraw()
  }
  /** Keeps an element of the page on its place on the map. */
  pin(el: HTMLElement, at: XY) {
    this.anchors.set(el, at)
    this.place(el, at)
    return () => void this.anchors.delete(el)
  }

  /* Moving about */
  toScreen(x: number, y: number): XY {
    return [
      (x - this.view.cx) * this.view.scale + this.w / 2,
      (y - this.view.cy) * this.view.scale + this.h / 2,
    ]
  }
  toWorld(px: number, py: number): XY {
    return [
      (px - this.w / 2) / this.view.scale + this.view.cx,
      (py - this.h / 2) / this.view.scale + this.view.cy,
    ]
  }
  private hold(v: View): View {
    const least = Math.max(this.w / WIDE, this.h / HIGH, 0.03)
    const scale = clamp(v.scale, least, Z12 * 2 ** 4.2)
    const x = this.w / 2 / scale,
      y = this.h / 2 / scale
    // What a sheet covers does not count, so the southern edge can rise above it.
    return { scale, cx: clamp(v.cx, x, WIDE - x), cy: clamp(v.cy, y, HIGH - y + this.pad.bottom / scale) }
  }
  /** Once a sheet has gone, the map closes the gap it left. */
  closeGap() {
    if (!this.w || this.flight) return
    const to = this.hold(this.view)
    if (Math.abs(to.cy - this.view.cy) * to.scale > 1) this.go(to, 260)
  }
  go(v: Partial<View>, ms = 700) {
    const to = this.hold({ ...this.view, ...v })
    this.slide = undefined
    if (this.still || !ms || !this.w) {
      this.flight = undefined
      this.view = to
      this.moved()
    } else this.flight = { from: { ...this.view }, to, t0: performance.now(), ms }
    this.wake()
  }
  /** Brings a set of places into the part of the map that is not covered. */
  fit(points: XY[], ms = 800, most = Z12 * 2 ** 2.2) {
    if (!points.length || !this.w) return
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const a = Math.min(...xs),
      b = Math.max(...xs),
      c = Math.min(...ys),
      d = Math.max(...ys)
    const { top, right, bottom, left } = this.pad
    const w = Math.max(80, this.w - left - right - 60),
      h = Math.max(80, this.h - top - bottom - 60)
    const scale = this.hold({
      cx: 0,
      cy: 0,
      scale: Math.min(w / (b - a || 1), h / (d - c || 1), most),
    }).scale
    this.go(
      { scale, cx: (a + b) / 2 + (right - left) / 2 / scale, cy: (c + d) / 2 + (bottom - top) / 2 / scale },
      ms,
    )
  }
  /** Moves only when the place is hidden or off the screen. */
  show(x: number, y: number, scale?: number) {
    const [px, py] = this.toScreen(x, y),
      { top, right, bottom, left } = this.pad
    const hidden = px < left + 40 || px > this.w - right - 40 || py < top + 60 || py > this.h - bottom - 40
    if (!hidden && (!scale || this.view.scale >= scale)) return
    const s = Math.max(this.view.scale, scale ?? 0)
    this.go({ scale: s, cx: x + (right - left) / 2 / s, cy: y + (bottom - top) / 2 / s })
  }
  zoom(by: number, at: XY = [this.w / 2, this.h / 2], ms = 260) {
    const [x, y] = this.toWorld(...at),
      from = this.flight?.to ?? this.view
    const { scale } = this.hold({ ...from, scale: from.scale * by })
    this.go({ scale, cx: x - (at[0] - this.w / 2) / scale, cy: y - (at[1] - this.h / 2) / scale }, ms)
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    if (!w || !h || (w === this.w && h === this.h)) return
    const first = !this.w
    this.w = w
    this.h = h
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    for (const c of [this.fx, this.top]) {
      c.width = w * this.dpr
      c.height = h * this.dpr
    }
    this.base.width = w * (1 + this.margin * 2) * this.dpr
    this.base.height = h * (1 + this.margin * 2) * this.dpr
    this.base.style.width = w * (1 + this.margin * 2) + 'px'
    this.base.style.height = h * (1 + this.margin * 2) + 'px'
    if (!first) this.view = this.hold(this.view)
    this.stale = { base: true, top: true, fx: true }
    this.under?.resize()
    this.moved()
    this.wake()
  }
  private moved() {
    this.stale.top = this.stale.fx = true
    clearTimeout(this.settle)
    this.settle = window.setTimeout(() => {
      this.stale.base = true
      this.wake()
    }, 110)
    for (const [el, at] of this.anchors) this.place(el, at)
    this.under?.view(this.view)
    this.on.move()
  }
  private place(el: HTMLElement, at: XY) {
    let [x, y] = this.toScreen(...at)
    if (el.dataset.card !== undefined) {
      // A card sits above its home, or below when there is no room, and never leaves the screen.
      const w = el.offsetWidth,
        h = el.offsetHeight,
        { top, right, bottom, left } = this.pad
      const up = y - h - 40 > top || y - top > this.h - bottom - y
      x = clamp(x - w / 2, left + 8, Math.max(left + 8, this.w - right - w - 8))
      y = up ? Math.max(top + 6, y - h - 40) : Math.min(y + 20, this.h - bottom - h - 6)
    }
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
  }
  private redraw() {
    this.stale.top = this.stale.fx = true
    this.wake()
  }
  private wake() {
    if (!this.frame && !document.hidden && this.w && this.ink) this.frame = requestAnimationFrame(this.tick)
  }
  private phase(i: number, now: number) {
    return ease(clamp((now - this.changed - this.delay[i]!) / 340, 0, 1))
  }
  private tick = (now: number) => {
    this.frame = 0
    const f = this.flight
    if (f) {
      const k = clamp((now - f.t0) / f.ms, 0, 1),
        e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
      const scale = f.from.scale * (f.to.scale / f.from.scale) ** e
      // Keeps the point both views share still on the screen, so a zoom does not swing sideways.
      const q =
        Math.abs(f.to.scale - f.from.scale) < 1e-6
          ? e
          : (1 / f.from.scale - 1 / scale) / (1 / f.from.scale - 1 / f.to.scale)
      this.view = {
        scale,
        cx: f.from.cx + (f.to.cx - f.from.cx) * q,
        cy: f.from.cy + (f.to.cy - f.from.cy) * q,
      }
      if (k === 1) this.flight = undefined
      this.moved()
    } else if (this.slide) {
      const { vx, vy } = this.slide
      this.view = this.hold({
        ...this.view,
        cx: this.view.cx - vx / this.view.scale,
        cy: this.view.cy - vy / this.view.scale,
      })
      this.slide = Math.hypot(vx, vy) < 0.4 ? undefined : { vx: vx * 0.93, vy: vy * 0.93 }
      this.moved()
    }
    const changing = now < this.busy
    if (this.stale.base) this.paintBase()
    else this.shiftBase()
    if (this.stale.top || changing) this.paintTop(now)
    const alive = !this.still && this.alive(now)
    if (this.stale.fx || (alive && now - this.lastFx > 30)) {
      this.paintFx(now)
      this.lastFx = now
    }
    if (this.flight || this.slide || changing || alive) this.wake()
  }
  private alive(now: number) {
    return (
      this.edges.length > 0 ||
      this.lines.size > 0 ||
      this.ghosts.length > 0 ||
      this.hot !== undefined ||
      this.picked !== undefined ||
      now < this.busy ||
      [...this.aura.values()].some((a) => a.on || a.k > 0)
    )
  }

  /* The ground */
  private tiles(v: View, more = 0) {
    const x = (this.w / 2 / v.scale) * (1 + more),
      y = (this.h / 2 / v.scale) * (1 + more),
      out: number[] = []
    for (
      let r = Math.max(0, Math.floor((v.cy - y) / TILE));
      r <= Math.min(ROWS - 1, Math.floor((v.cy + y) / TILE));
      r++
    )
      for (
        let c = Math.max(0, Math.floor((v.cx - x) / TILE));
        c <= Math.min(COLS - 1, Math.floor((v.cx + x) / TILE));
        c++
      )
        out.push(r * COLS + c)
    return out
  }
  private aim(ctx: CanvasRenderingContext2D, margin = 0) {
    const { cx, cy, scale } = this.view,
      s = scale * this.dpr
    ctx.setTransform(
      s,
      0,
      0,
      s,
      (this.w * (0.5 + margin) - cx * scale) * this.dpr,
      (this.h * (0.5 + margin) - cy * scale) * this.dpr,
    )
  }
  private paintBase() {
    this.stale.base = false
    const ctx = this.base.getContext?.('2d')
    if (!ctx) return
    const { ink, view } = this,
      z = zoomOf(view.scale),
      px = 1 / view.scale
    this.drawn = { ...view }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    if (this.under) ctx.clearRect(0, 0, this.base.width, this.base.height)
    else {
      ctx.fillStyle = ink.land
      ctx.fillRect(0, 0, this.base.width, this.base.height)
    }
    this.aim(ctx, this.margin)
    const tiles = this.tiles(view, this.margin * 2)
    const fill = (layer: GroundLayer, colour: string, alpha = 1) => {
      ctx.fillStyle = colour
      ctx.globalAlpha = alpha
      for (const t of tiles) ctx.fill(shape(layer, t, true), 'evenodd')
    }
    const line = (layer: GroundLayer, colour: string, width: number, alpha = 1) => {
      ctx.strokeStyle = colour
      ctx.lineWidth = width * px
      ctx.globalAlpha = alpha
      for (const t of tiles) ctx.stroke(shape(layer, t, false))
    }
    ctx.lineJoin = ctx.lineCap = 'round'
    if (!this.under) {
      fill('park', ink.park)
      if (z > 12.4) fill('campus', ink.border, 0.14)
      if (z > 13.2) fill('hospital', ink.border, 0.2)
      fill('sea', ink.water)
      fill('river', ink.water)
      fill('pond', ink.water)
      line('stream', ink.water, clamp((z - 10) * 0.7, 1, 3))
      const wide = clamp((z - 11) * 0.55 + 0.5, 0.5, 5)
      if (z > 13.6) line('lane', ink.road, wide * 0.55, clamp((z - 13.6) * 0.9, 0, 0.7))
      if (z > 12.2) line('middle', ink.road, wide * 0.7, clamp((z - 12.2) * 0.7, 0, 0.8))
      line('main', ink.road, wide, 0.85)
      line('highway', ink.road, wide * 1.3, 1)
    }
    // City limits
    ctx.strokeStyle = ink.border
    ctx.lineWidth = 1 * px
    ctx.globalAlpha = 0.5
    ctx.setLineDash([5 * px, 4 * px])
    ctx.beginPath()
    for (const a of world().areas)
      for (const ring of a.rings) ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
    ctx.setLineDash([])
    // Every railway in its own colour. When a journey is asked for, the lines that do not serve it step back.
    const { edges, stops } = world(),
      busy = this.edges.length > 0 || this.lines.size > 0,
      fat = clamp((z - 9.4) * 0.92, 1.3, 6)
    for (const pass of [0, 1])
      edges.forEach((e, i) => {
        ctx.strokeStyle = pass ? this.colours[e.line]! : ink.halo
        ctx.globalAlpha = busy ? (pass ? 0.3 : 0.5) : pass ? 1 : 0.9
        ctx.lineWidth = (pass ? fat : fat + 2.2) * px
        ctx.stroke(beside(i, z, fat * px))
      })
    ctx.globalAlpha = 1
    for (const s of stops) {
      const n = s.lines.length
      if (!n || (z < 11.2 && n < 6) || (z < 12 && n < 3)) continue
      const r = (n > 2 ? clamp((z - 9.6) * 1.35, 2.6, 7) : clamp((z - 10.6) * 1.3, 1.6, 5.4)) * px
      ctx.beginPath()
      ctx.arc(s.x, s.y, r, 0, 7)
      ctx.fillStyle = ink.night ? ink.panel : '#fff'
      ctx.fill()
      ctx.strokeStyle = n > 1 ? ink.ink : this.colours[s.lines[0]!]!
      ctx.lineWidth = clamp((z - 9) * 0.45, 1.1, 2.6) * px
      ctx.stroke()
    }
    this.shiftBase()
  }
  /** While the map moves the last picture of the ground slides along, and is drawn again when it rests. */
  private shiftBase() {
    const { drawn: d, view: v } = this,
      k = v.scale / d.scale
    const x = this.w / 2 + (d.cx - v.cx) * v.scale - this.w * (0.5 + this.margin) * k,
      y = this.h / 2 + (d.cy - v.cy) * v.scale - this.h * (0.5 + this.margin) * k
    this.base.style.transform = `translate(${x}px,${y}px) scale(${k})`
  }

  /* The homes */
  private lamps() {
    const { lit, near, off, night, panel } = this.ink,
      R = 48,
      paper = night ? panel : '#fff'
    const make = (c: HTMLCanvasElement, draw: (g: CanvasRenderingContext2D) => void) => {
      c.width = c.height = R * 2
      const g = c.getContext?.('2d')
      if (!g) return
      g.translate(R, R)
      g.lineJoin = 'round'
      draw(g)
    }
    const house = (g: CanvasRenderingContext2D) => {
      g.beginPath()
      g.moveTo(0, -15)
      g.lineTo(15, -2.5)
      g.lineTo(11, -2.5)
      g.lineTo(11, 11)
      g.lineTo(-11, 11)
      g.lineTo(-11, -2.5)
      g.lineTo(-15, -2.5)
      g.closePath()
    }
    const door = (g: CanvasRenderingContext2D, colour: string) => {
      g.fillStyle = colour
      g.fillRect(-3.2, 1.5, 6.4, 9.5)
    }
    // Each mark takes a quarter of its picture, whatever its shape. Far out it is a dot, close up a house.
    make(this.lamp.lit, (g) => {
      g.shadowColor = 'rgba(10,20,45,.35)'
      g.shadowBlur = 5
      g.shadowOffsetY = 2
      house(g)
      g.strokeStyle = paper
      g.lineWidth = 6
      g.stroke()
      g.shadowColor = 'transparent'
      g.fillStyle = lit
      g.fill()
      door(g, paper)
    })
    make(this.lamp.near, (g) => {
      house(g)
      g.strokeStyle = paper
      g.lineWidth = 8
      g.stroke()
      g.fillStyle = near
      g.fill()
      door(g, paper)
    })
    make(this.lamp.off, (g) => {
      house(g)
      g.strokeStyle = paper
      g.lineWidth = 6
      g.stroke()
      g.fillStyle = off
      g.fill()
      door(g, paper)
    })
    make(this.lamp.litFar, (g) => {
      g.beginPath()
      g.arc(0, 0, 14.5, 0, 7)
      g.fillStyle = paper
      g.fill()
      g.beginPath()
      g.arc(0, 0, 10.5, 0, 7)
      g.fillStyle = lit
      g.fill()
    })
    make(this.lamp.nearFar, (g) => {
      g.beginPath()
      g.arc(0, 0, 12, 0, 7)
      g.fillStyle = paper
      g.fill()
      g.beginPath()
      g.arc(0, 0, 9, 0, 7)
      g.fillStyle = near
      g.fill()
    })
  }
  /** How big a light is, in pixels. A few answers can afford to be larger than nine thousand. */
  private crowd(now: number) {
    // While most of the old lights are still on they must not swell, or the whole city turns white.
    const k = clamp((now - this.changed) / Math.max(1, this.busy - this.changed), 0, 1)
    return this.wasLit + (this.lit - this.wasLit) * k ** 2
  }
  private bulb() {
    const lit = this.crowd(performance.now())
    const z = zoomOf(this.view.scale)
    const steps = [
      [0, 1.7],
      [80, 1.6],
      [600, 1.5],
      [1500, 1.15],
      [4000, 0.66],
      [9000, 0.58],
    ] as const
    const n = Math.max(
        1,
        steps.findIndex((v) => v[0] >= lit),
      ),
      a = steps[n - 1]!,
      b = steps[n]!,
      crowd = a[1] + ((b[1] - a[1]) * (lit - a[0])) / (b[0] - a[0])
    return clamp(2.2 * 1.5 ** (z - 11.7) * crowd, 1.5, 9.5)
  }
  private paintTop(now: number) {
    this.stale.top = false
    const ctx = this.top.getContext?.('2d')
    if (!ctx) return
    const { homes } = world(),
      { w, h, ink } = this,
      { cx, cy, scale } = this.view,
      r = this.bulb()
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const ox = w / 2 - cx * scale,
      oy = h / 2 - cy * scale
    const moving = now < this.busy
    const lit: number[] = [],
      near: number[] = []
    const dim = Math.min(2.6, r * 0.42),
      small = Math.min(r, 6) * 2.5,
      far = r < 4.4,
      pic = { lit: far ? this.lamp.litFar : this.lamp.lit, near: far ? this.lamp.nearFar : this.lamp.near }
    ctx.fillStyle = ink.out
    ctx.globalAlpha = 1
    for (const o of homes) {
      const x = o.x * scale + ox,
        y = o.y * scale + oy
      if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue
      const i = o.id
      let a = this.litB[i]!,
        b = this.nearB[i]!
      if (moving) {
        const k = this.phase(i, now)
        a = this.litA[i]! + (a - this.litA[i]!) * k
        b = this.nearA[i]! + (b - this.nearA[i]!) * k
      }
      if (a > 0.02) lit.push(x, y, a)
      if (b > 0.02) near.push(x, y, b)
      if (a < 0.5 && b < 0.3) {
        if (far || !this.filtering || zoomOf(scale) < 13.7) ctx.fillRect(x - dim, y - dim, dim * 2, dim * 2)
        else ctx.drawImage(this.lamp.off, x - small, y - small, small * 2, small * 2)
      }
    }
    const sprite = r * 4
    for (let i = 0; i < near.length; i += 3) {
      ctx.globalAlpha = 0.8 + near[i + 2]! * 0.2
      ctx.drawImage(pic.near, near[i]! - sprite, near[i + 1]! - sprite, sprite * 2, sprite * 2)
    }
    const faint = this.filtering || !far ? 1 : 0.72
    for (let i = 0; i < lit.length; i += 3) {
      // A home that has just come on overshoots a little before it settles.
      const a = lit[i + 2]!,
        s = sprite * (a < 1 ? 0.6 + a * 0.75 - Math.max(0, a - 0.7) * 1.1 : 1)
      ctx.globalAlpha = Math.min(1, a) * faint
      ctx.drawImage(pic.lit, lit[i]! - s, lit[i + 1]! - s, s * 2, s * 2)
    }
    ctx.globalAlpha = 1
    this.paintNames(ctx)
  }
  private paintNames(ctx: CanvasRenderingContext2D) {
    const { ink, w, h } = this,
      { areas, homes } = world(),
      z = zoomOf(this.view.scale)
    const taken: Box[] = []
    const free = (b: Box) =>
      b[0] > 4 &&
      b[0] + b[2] < w - 4 &&
      b[1] > this.pad.top - 2 &&
      b[1] + b[3] < h - this.pad.bottom + 2 &&
      taken.every(
        (t) => b[0] > t[0] + t[2] || t[0] > b[0] + b[2] || b[1] > t[1] + t[3] || t[1] > b[1] + b[3],
      )
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const [el, at] of this.anchors)
      if (el.dataset.pin) {
        const [x, y] = this.toScreen(...at)
        const tw = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 80
        taken.push([x - tw / 2 - 4, y - 54, tw + 8, 62])
      }
    // Prices
    this.tagged = []
    const most = !this.filtering && z < 13.4 ? 0 : (w < 640 ? 7 : 14) * (z < 12.6 ? 1 : z < 13.6 ? 1.7 : 3)
    ctx.font = '800 13px ' + ink.number
    const tag = (id: number, big: boolean) => {
      const o = homes[id]!,
        [x, y] = this.toScreen(o.x, o.y),
        text = this.text.price(id)
      const tw = ctx.measureText(text).width + 16,
        box: Box = [x - tw / 2, y - 32, tw, 23]
      if (x < 0 || x > w || y < 0 || y > h) return
      if (!big && !free([box[0] - 3, box[1] - 3, box[2] + 6, box[3] + 12])) return
      taken.push([box[0] - 3, box[1] - 3, box[2] + 6, box[3] + 12])
      this.tagged.push({ id, box })
      const full = this.litB[id] === 1
      ctx.fillStyle = full || big ? ink.tag : ink.panel
      ctx.beginPath()
      ctx.roundRect?.(box[0], box[1], box[2], box[3], 7)
      ctx.moveTo(x - 5, box[1] + 23)
      ctx.lineTo(x, box[1] + 28)
      ctx.lineTo(x + 5, box[1] + 23)
      ctx.fill()
      if (!full && !big) {
        ctx.strokeStyle = ink.near
        ctx.lineWidth = 1.4
        ctx.setLineDash([3, 2.5])
        ctx.beginPath()
        ctx.roundRect?.(box[0], box[1], box[2], box[3], 7)
        ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.fillStyle = full || big ? ink.tagInk : ink.ink
      ctx.fillText(text, x, box[1] + 12)
    }
    for (const id of [this.picked, this.hot]) if (id !== undefined) tag(id, true)
    let shown = 0
    for (const id of this.order) {
      if (shown >= most) break
      if (id === this.picked || id === this.hot) continue
      const before = this.tagged.length
      tag(id, false)
      shown += this.tagged.length - before
    }
    // Places
    if (z < 13.3) {
      const list = areas.map((_, i) => i)
      if (this.counts) list.sort((a, b) => this.counts![b]! - this.counts![a]!)
      list.sort((a, b) => Number(this.chosen.includes(b)) - Number(this.chosen.includes(a)))
      for (const i of list) {
        const a = areas[i]!,
          [x, y] = this.toScreen(a.x, a.y),
          on = this.chosen.includes(i) || this.hotArea === i,
          none = this.counts?.[i] === 0,
          name = this.text.area(i),
          note = this.text.note(i)
        ctx.font = '750 13px ' + ink.font
        const wide = ctx.measureText(name).width
        ctx.font = '600 11.5px ' + ink.font
        const tw = Math.max(wide, note ? ctx.measureText(note).width : 0) + 18,
          th = note ? 37 : 23,
          box: Box = [x - tw / 2, y - th / 2, tw, th]
        if (!free(box)) continue
        taken.push([box[0] - 4, box[1] - 4, tw + 8, th + 8])
        ctx.globalAlpha = none ? 0.6 : 0.93
        ctx.fillStyle = on ? ink.lit : ink.panel
        ctx.beginPath()
        ctx.roundRect?.(...box, 9)
        ctx.fill()
        ctx.globalAlpha = none ? 0.6 : 1
        ctx.fillStyle = on ? ink.panel : ink.ink
        ctx.font = '750 13px ' + ink.font
        ctx.fillText(name, x, note ? y - 8 : y + 0.5)
        if (note) {
          ctx.fillStyle = on ? ink.panel : none ? ink.name : ink.lit
          ctx.font = '600 11.5px ' + ink.font
          ctx.fillText(note, x, y + 9)
        }
        ctx.globalAlpha = 1
      }
    }
    // Stations carry the signs people follow on the platform.
    if (z > 11.4)
      for (const s of this.ranks) {
        const n = s.lines.length
        if (!n || n < (z < 12 ? 6 : z < 12.6 ? 4 : z < 13.2 ? 3 : z < 13.8 ? 2 : 1)) break
        const [x, y] = this.toScreen(s.x, s.y)
        if (x < 0 || y < 0 || x > w || y > h) continue
        const { lines } = world(),
          close = z > 13.7,
          size = close ? 17 : 15
        const signs = close
          ? [...new Map(s.lines.map((i) => [codeOf(lines[i]!) + ownerOf(lines[i]!), lines[i]!])).values()]
              .slice(0, 7)
              .map((l) => ['line:' + l, () => lineSign(l)] as const)
          : [...new Set(s.lines.map((i) => ownerOf(lines[i]!)))]
              .slice(0, 3)
              .map((o) => ['owner:' + o, () => ownerSign(o)] as const)
        const text = this.text.stop(s.id),
          font = (n > 3 || close ? '750 ' : '650 ') + (close ? 13.5 : 12.5) + 'px ' + ink.font
        ctx.font = font
        const tw = ctx.measureText(text).width,
          row = signs.length * (size + 2),
          all = close ? Math.max(tw, row) : tw + row + 3,
          box: Box = [x - all / 2 - 3, y + 8, all + 6, close ? 38 : 19]
        if (!free(box)) continue
        taken.push(box)
        const mid = close ? y + 17 : y + 18
        const left = close ? x - row / 2 : x - all / 2
        signs.forEach(([key, svg], i) => {
          const pic = signImage(key, svg, () => this.redraw())
          if (pic)
            ctx.drawImage(pic, left + i * (size + 2), close ? y + 28 : mid - size / 2 - 0.5, size, size)
        })
        ctx.strokeStyle = ink.halo
        ctx.lineWidth = 3.6
        ctx.fillStyle = ink.ink
        const at = close ? x : left + row + 3 + tw / 2
        ctx.strokeText(text, at, mid)
        ctx.fillText(text, at, mid)
      }
  }
  private ranks = [...world().stops].sort((a, b) => b.lines.length - a.lines.length)

  /* What moves */
  private paintFx(now: number) {
    this.stale.fx = false
    const ctx = this.fx.getContext?.('2d')
    if (!ctx) return
    const { w, h, ink, view } = this,
      px = 1 / view.scale,
      z = zoomOf(view.scale),
      { areas, edges, homes } = world()
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    this.aim(ctx)
    ctx.lineJoin = ctx.lineCap = 'round'
    const beat = this.still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 520)
    // The rest of the city steps back when some districts are chosen.
    const trace = (i: number) => {
      for (const ring of areas[i]!.rings) {
        ring.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
      }
    }
    if (this.chosen.length) {
      ctx.beginPath()
      ctx.rect(-9000, -9000, WIDE + 18000, HIGH + 18000)
      this.chosen.forEach(trace)
      ctx.fillStyle = ink.land
      ctx.globalAlpha = ink.night ? 0.5 : 0.55
      ctx.fill('evenodd')
      ctx.beginPath()
      this.chosen.forEach(trace)
      ctx.strokeStyle = ink.lit
      ctx.globalAlpha = 0.25
      ctx.lineWidth = 7 * px
      ctx.stroke()
      ctx.globalAlpha = 0.95
      ctx.lineWidth = 1.8 * px
      ctx.stroke()
    }
    if (this.hotArea !== undefined) {
      ctx.beginPath()
      trace(this.hotArea)
      ctx.fillStyle = ink.lit
      ctx.globalAlpha = 0.09
      ctx.fill('evenodd')
      ctx.strokeStyle = ink.lit
      ctx.globalAlpha = 0.7
      ctx.lineWidth = 1.5 * px
      ctx.stroke()
    }
    // Water, green and towers answer to "what can I see".
    const tiles = this.tiles(view)
    for (const [k, a] of this.aura) {
      a.k = this.still ? Number(a.on) : clamp(a.k + (a.on ? 0.07 : -0.09), 0, 1)
      if (!a.k) continue
      const lines = k === 'road',
        colour =
          k === 'park'
            ? ink.green
            : k === 'campus' || k === 'hospital'
              ? ink.lit
              : k === 'road' || k === 'rail'
                ? '#ff5a4a'
                : ink.river
      if (k === 'tower' || k === 'skytree') {
        const at = towers.find((t) => t[0] === k)![1]
        for (let i = 0; i < 3; i++) {
          const p = this.still ? (i + 1) / 3 : (now / 2600 + i / 3) % 1
          ctx.beginPath()
          ctx.arc(at[0], at[1], (6 + p * 70) * px, 0, 7)
          ctx.strokeStyle = k === 'tower' ? '#ff7a45' : '#7cc7ff'
          ctx.globalAlpha = (1 - p) * a.k
          ctx.lineWidth = 2.4 * px
          ctx.stroke()
        }
        ctx.beginPath()
        ctx.arc(at[0], at[1], 5 * px, 0, 7)
        ctx.fillStyle = k === 'tower' ? '#ff7a45' : '#7cc7ff'
        ctx.globalAlpha = a.k
        ctx.fill()
        continue
      }
      if (k === 'fuji') continue
      if (k === 'rail') {
        ctx.strokeStyle = colour
        ctx.globalAlpha = 0.3 * a.k
        ctx.lineWidth = Math.max(3 * px, 200 / METRES)
        ctx.beginPath()
        for (const e of edges) e.path.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
        continue
      }
      for (const layer of (lines
        ? ['highway', 'main']
        : k === 'river'
          ? ['river', 'stream']
          : [k]) as GroundLayer[]) {
        const stroke = lines || layer === 'stream'
        for (const t of tiles) {
          const p = shape(layer, t, !stroke)
          if (!stroke) {
            ctx.fillStyle = colour
            ctx.globalAlpha = (0.34 + beat * 0.2) * a.k
            ctx.fill(p, 'evenodd')
          }
          ctx.strokeStyle = colour
          ctx.globalAlpha = (lines ? 0.3 : 0.16 + beat * 0.12) * a.k
          ctx.lineWidth = lines ? Math.max(3 * px, 160 / METRES) : (stroke ? 3 : 9) * px
          ctx.stroke(p)
          if (!lines) {
            ctx.globalAlpha = 0.9 * a.k
            ctx.lineWidth = 1.3 * px
            ctx.stroke(p)
          }
        }
      }
    }
    // Lines
    const { colours } = this,
      wide = clamp((z - 9.6) * 1.15, 2, 6.5),
      quiet = this.way.length ? 0.22 : 1
    const front =
      this.wave && !this.still ? ease(clamp((now - this.wave) / 1150, 0, 1)) * this.waveMax : Infinity
    const only = this.lines.size > 0
    const drawn = new Set<number>()
    if (only)
      edges.forEach((e, i) => {
        if (!this.lines.has(e.line)) return
        drawn.add(i)
        const p = beside(i, z, wide * px)
        ctx.strokeStyle = colours[e.line]!
        ctx.globalAlpha = (0.25 + beat * 0.12) * quiet
        ctx.lineWidth = wide * 3.4 * px
        ctx.stroke(p)
        ctx.globalAlpha = quiet
        ctx.lineWidth = wide * px
        ctx.stroke(p)
      })
    const part = (e: LitEdge, k: number) => {
      const path = edges[e.edge]!.path,
        n = Math.max(1, Math.ceil(k * (path.length - 1)))
      ctx.beginPath()
      for (let i = 0; i <= n; i++) {
        const q = Math.min(k, i / (path.length - 1)),
          [x, y] = along(e.edge, e.flip ? 1 - q : q)
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
    }
    for (const pass of [0, 1])
      for (const e of this.edges) {
        if (front <= e.near) continue
        const { line } = edges[e.edge]!,
          k = Math.min(1, (front - e.near) / (e.far - e.near || 1))
        const strong = (only && !this.lines.has(line) ? 0.3 : 1) * quiet
        ctx.strokeStyle = colours[line]!
        ctx.globalAlpha = (pass ? 0.95 : ink.night ? 0.2 : 0.14) * strong
        ctx.lineWidth = wide * (pass ? 0.8 : 3) * px
        if (k < 1) {
          part(e, k)
          ctx.stroke()
        } else ctx.stroke(track(e.edge).path)
      }
    // Light runs along the tracks towards the place everyone is going.
    if (!this.still && this.edges.length) {
      const every = 7,
        drift = ((now / 1000) * 3.2) % every
      ctx.fillStyle = ink.night ? '#fff' : ink.ink
      ctx.globalAlpha = 0.9 * quiet
      ctx.beginPath()
      const r = wide * 0.42 * px
      for (const e of this.edges)
        for (
          let m = Math.ceil((e.near + drift) / every) * every - drift;
          m < Math.min(e.far, front);
          m += every
        ) {
          const k = (m - e.near) / (e.far - e.near || 1),
            [x, y] = along(e.edge, e.flip ? 1 - k : k)
          ctx.moveTo(x + r, y)
          ctx.arc(x, y, r, 0, 7)
        }
      ctx.fill()
    }
    if (this.hotLine !== undefined && !this.lines.has(this.hotLine))
      edges.forEach((e, i) => {
        if (e.line !== this.hotLine) return
        ctx.strokeStyle = colours[e.line]!
        ctx.globalAlpha = 0.9
        ctx.lineWidth = wide * px
        ctx.stroke(track(i).path)
      })
    // The chosen home and how it gets there
    for (const way of this.way) {
      for (const i of way.edges) {
        ctx.strokeStyle = ink.halo
        ctx.globalAlpha = 0.9
        ctx.lineWidth = wide * 2.3 * px
        ctx.stroke(track(i).path)
      }
      for (const i of way.edges) {
        ctx.strokeStyle = colours[edges[i]!.line]!
        ctx.globalAlpha = 1
        ctx.lineWidth = wide * 1.35 * px
        ctx.stroke(track(i).path)
      }
      const foot: [XY, XY][] = []
      const first = way.stops[0],
        last = way.stops.at(-1)
      if (first)
        foot.push([
          [way.x, way.y],
          [first.x, first.y],
        ])
      if (way.to) foot.push([last ? [last.x, last.y] : [way.x, way.y], way.to])
      ctx.strokeStyle = ink.night ? '#fff' : ink.ink
      ctx.globalAlpha = 0.95
      ctx.lineWidth = 2.6 * px
      ctx.setLineDash([1 * px, 6 * px])
      ctx.lineDashOffset = this.still ? 0 : (-(now / 40) % 7) * px
      ctx.beginPath()
      for (const [a, b] of foot) {
        ctx.moveTo(...a)
        ctx.lineTo(...b)
      }
      ctx.stroke()
      ctx.setLineDash([])
      for (const s of way.stops) {
        ctx.beginPath()
        ctx.arc(s.x, s.y, 5 * px, 0, 7)
        ctx.fillStyle = ink.panel
        ctx.fill()
        ctx.lineWidth = 2.4 * px
        ctx.strokeStyle = ink.ink
        ctx.stroke()
      }
    }
    // Pulses
    const r = this.bulb()
    if (this.ghosts.length) {
      const p = this.still ? 0.4 : (now / 900) % 1
      ctx.strokeStyle = ink.ink
      ctx.lineWidth = 1.3 * px
      ctx.globalAlpha = (1 - p) * 0.75
      ctx.beginPath()
      for (const id of this.ghosts) {
        const o = homes[id]!,
          R = (r + 1 + p * r * 2.4) * px
        ctx.moveTo(o.x + R, o.y)
        ctx.arc(o.x, o.y, R, 0, 7)
      }
      ctx.stroke()
    }
    for (const id of new Set([this.hot, this.picked]))
      if (id !== undefined) {
        const o = homes[id]!
        for (const q of [0, 0.5]) {
          const p = this.still ? 0.3 : (now / 1300 + q) % 1
          ctx.beginPath()
          ctx.arc(o.x, o.y, (r + 3 + p * 24) * px, 0, 7)
          ctx.strokeStyle = ink.lit
          ctx.lineWidth = 2.4 * px
          ctx.globalAlpha = 1 - p
          ctx.stroke()
        }
      }
    if (this.aura.get('fuji')?.k) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      const y = this.pad.top + (h - this.pad.top - this.pad.bottom) * 0.62,
        k = this.aura.get('fuji')!.k
      const sky = ctx.createLinearGradient(0, 0, 170, 0)
      sky.addColorStop(0, alpha('#ffb27a', 0.4 * k))
      sky.addColorStop(1, alpha('#ffb27a', 0))
      ctx.globalAlpha = 1
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 170, h)
      ctx.fillStyle = '#ffb27a'
      ctx.globalAlpha = k
      ctx.beginPath()
      ctx.moveTo(14, y)
      ctx.lineTo(38, y - 26)
      ctx.lineTo(50, y - 26)
      ctx.lineTo(74, y)
      ctx.fill()
      ctx.font = '700 12px ' + ink.font
      ctx.textAlign = 'left'
      ctx.fillStyle = ink.ink
      ctx.fillText(this.text.fuji, 14, y + 16)
    }
    ctx.globalAlpha = 1
  }
  colours: string[] = []

  /* Hands on the map */
  hit(px: number, py: number, reach = 9): Hit {
    const [x, y] = this.toWorld(px, py),
      { homes, stops, edges, areas } = world(),
      z = zoomOf(this.view.scale)
    const area = areas.findIndex((a) => insideArea(a, x, y)),
      at = { x, y, area: area < 0 ? undefined : area }
    for (const t of this.tagged)
      if (px >= t.box[0] && px <= t.box[0] + t.box[2] && py >= t.box[1] && py <= t.box[1] + t.box[3] + 6)
        return { ...at, kind: 'home', id: t.id }
    let best: Hit | undefined,
      d = Math.max(reach, this.bulb() + 3)
    if (this.filtering || z > 12.8)
      for (const id of homesNear(x, y, d / this.view.scale)) {
        const o = homes[id]!,
          state = this.litB[id]! + this.nearB[id]!
        if (!state && z < 12.9) continue
        const far = Math.hypot(o.x - x, o.y - y) * this.view.scale + (this.litB[id] ? 0 : 3)
        if (far < d) {
          d = far
          best = { ...at, kind: 'home', id }
        }
      }
    let s = z > 12.3 ? reach : 7
    for (const o of stops) {
      if (z <= 12.3 && o.lines.length < 4) continue
      const far = Math.hypot(o.x - x, o.y - y) * this.view.scale
      if (far < s && (!best || far < d - 3)) {
        s = far
        best = { ...at, kind: 'stop', id: o.id }
      }
    }
    if (best) return best
    let e = 6
    const showing = new Set(this.edges.map((v) => v.edge))
    edges.forEach((o, i) => {
      const a = o.path[0]!,
        b = o.path.at(-1)!,
        room = 200 + Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
      if (Math.abs(a[0] - x) > room || Math.abs(a[1] - y) > room) return
      const far = (metresTo([o.path], x, y) / METRES) * this.view.scale - (showing.has(i) ? 1.5 : 0)
      if (far < e) {
        e = far
        best = { ...at, kind: 'line', line: o.line }
      }
    })
    return best ?? (area < 0 ? { ...at, kind: 'none' } : { ...at, kind: 'area', id: area })
  }
  private listen() {
    const el = this.host,
      held = new Map<number, XY>()
    let start: XY | undefined,
      spot0: XY = [0, 0],
      moved = false,
      press = 0,
      last = 0,
      v: XY = [0, 0],
      span = 0,
      tapped = 0
    const local = (e: MouseEvent): XY => {
      const b = el.getBoundingClientRect()
      return [e.clientX - b.left, e.clientY - b.top]
    }
    const listen = <K extends keyof HTMLElementEventMap>(
      k: K,
      f: (e: HTMLElementEventMap[K]) => void,
      o?: AddEventListenerOptions,
    ) => {
      el.addEventListener(k, f, o)
      this.off.push(() => el.removeEventListener(k, f, o))
    }
    const ours = (e: Event) => e.target instanceof HTMLCanvasElement || e.target === el
    listen('pointerdown', (e) => {
      if (!ours(e) || (e.pointerType === 'mouse' && e.button)) return
      el.setPointerCapture?.(e.pointerId)
      const p = local(e)
      held.set(e.pointerId, p)
      this.flight = this.slide = undefined
      if (held.size === 1) {
        start = p
        moved = false
        v = [0, 0]
        last = e.timeStamp
        clearTimeout(press)
        if (e.pointerType !== 'mouse')
          press = window.setTimeout(() => {
            if (moved || held.size !== 1) return
            moved = true
            navigator.vibrate?.(12)
            this.on.spot(this.hit(...p, 14), p)
          }, 480)
      } else {
        moved = true
        const [a, b] = [...held.values()]
        span = Math.hypot(a![0] - b![0], a![1] - b![1])
      }
    })
    listen('pointermove', (e) => {
      const p = local(e),
        old = held.get(e.pointerId)
      if (!old) {
        if (e.pointerType !== 'mouse' || !ours(e)) return
        const hit = this.hit(...p)
        el.style.cursor = hit.kind === 'none' || hit.kind === 'area' ? '' : 'pointer'
        const line = hit.kind === 'line' ? hit.line : undefined
        if (line !== this.hotLine) {
          this.hotLine = line
          this.redraw()
        }
        this.on.hover(hit)
        return
      }
      if (held.size === 1) {
        if (!moved && start && Math.hypot(p[0] - start[0], p[1] - start[1]) < 5) return
        moved = this.dragging = true
        const dx = p[0] - old[0],
          dy = p[1] - old[1],
          dt = Math.max(1, e.timeStamp - last)
        v = [v[0] * 0.4 + (dx / dt) * 16 * 0.6, v[1] * 0.4 + (dy / dt) * 16 * 0.6]
        last = e.timeStamp
        this.view = this.hold({
          ...this.view,
          cx: this.view.cx - dx / this.view.scale,
          cy: this.view.cy - dy / this.view.scale,
        })
        held.set(e.pointerId, p)
      } else {
        const mid = (): XY => {
          const [a, b] = [...held.values()]
          return [(a![0] + b![0]) / 2, (a![1] + b![1]) / 2]
        }
        const m0 = mid(),
          at = this.toWorld(...m0)
        held.set(e.pointerId, p)
        const m1 = mid(),
          [a, b] = [...held.values()],
          now = Math.hypot(a![0] - b![0], a![1] - b![1])
        const { scale } = this.hold({ ...this.view, scale: this.view.scale * (now / (span || now)) })
        span = now
        this.view = this.hold({
          scale,
          cx: at[0] - (m1[0] - this.w / 2) / scale,
          cy: at[1] - (m1[1] - this.h / 2) / scale,
        })
      }
      this.moved()
      this.wake()
    })
    const end = (e: PointerEvent) => {
      if (!held.delete(e.pointerId)) return
      clearTimeout(press)
      if (held.size) return
      this.dragging = false
      if (moved) {
        if (e.timeStamp - last < 60 && Math.hypot(...v) > 2 && !this.still)
          this.slide = { vx: v[0], vy: v[1] }
        this.wake()
        return
      }
      if (e.type !== 'pointerup') return
      const p = local(e)
      const hit = this.hit(...p, e.pointerType === 'mouse' ? 9 : 16)
      if (e.timeStamp - tapped < 380 && Math.hypot(p[0] - spot0[0], p[1] - spot0[1]) < 24) {
        tapped = 0
        if (hit.kind === 'home') this.on.enter(hit.id)
        else this.zoom(2, p)
        return
      }
      tapped = e.timeStamp
      spot0 = p
      this.on.tap(hit, p)
    }
    listen('pointerup', end)
    listen('pointercancel', end)
    listen('pointerleave', () => {
      if (this.hotLine !== undefined) {
        this.hotLine = undefined
        this.redraw()
      }
      this.on.hover(undefined)
    })
    listen('contextmenu', (e) => {
      if (!ours(e)) return
      e.preventDefault()
      const p = local(e)
      if (!held.size) this.on.spot(this.hit(...p), p)
    })
    listen(
      'wheel',
      (e) => {
        if (!ours(e)) return
        e.preventDefault()
        const by = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : e.deltaMode ? 0.06 : 0.0024))
        this.zoom(clamp(by, 0.5, 2), local(e), 0)
      },
      { passive: false },
    )
  }
  setHotArea(i: number | undefined) {
    if (i === this.hotArea) return
    this.hotArea = i
    this.redraw()
  }
  dragging = false
  get size(): XY {
    return [this.w, this.h]
  }
}
/** #rrggbb with an opacity. */
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
