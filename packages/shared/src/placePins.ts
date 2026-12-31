export type MapRect = { x: number; y: number; w: number; h: number }
export type PinInput = { id: string; x: number; y: number; w: number; h: number }

const EDGE = 5,
  GAP = 5

const clamp = (v: number, lo: number, hi: number): number =>
  lo <= hi ? Math.min(hi, Math.max(lo, v)) : Math.max(0, (lo + hi) / 2)

const overlaps = (a: MapRect, b: MapRect, pad: number): boolean =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y

const overlapArea = (a: MapRect, b: MapRect): number => {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return ox > 0 && oy > 0 ? ox * oy : 0
}

export function placePins(
  pins: readonly PinInput[],
  width: number,
  height: number,
  obstacles: readonly MapRect[] = [],
  /** Homes closer than this many pixels share one price tag. */
  merge = 10,
): { id: string; x: number; y: number; ids: string[] }[] {
  type Placed = { id: string; ax: number; ay: number; rect: MapRect; ids: string[] }
  const placed: Placed[] = []
  const r = Math.round

  for (const pin of pins) {
    let nearest: Placed | undefined
    let bestDist = Infinity
    for (const p of placed) {
      const d = (p.ax - pin.x) ** 2 + (p.ay - pin.y) ** 2
      if (d < bestDist) {
        bestDist = d
        nearest = p
      }
    }
    if (nearest !== undefined && bestDist <= merge * merge) {
      nearest.ids.push(pin.id)
      continue
    }

    const { x: ax, y: ay, w, h } = pin
    const mx = w + EDGE * 2 <= width ? EDGE : Math.floor(Math.max(0, (width - w) / 2))
    const my = h + EDGE * 2 <= height ? EDGE : Math.floor(Math.max(0, (height - h) / 2))
    const hiX = Math.floor(width - mx - w),
      hiY = Math.floor(height - my - h)
    const cx = (v: number): number => r(clamp(v, mx, hiX))
    const cy = (v: number): number => r(clamp(v, my, hiY))
    const inBounds = (x: number, y: number): boolean => x >= mx && y >= my && x <= hiX && y <= hiY

    const cands: readonly [number, number][] = [
      [cx(ax - 4), r(ay - h - 13)],
      [cx(ax - w + 4), r(ay - h - 13)],
      [cx(ax - w / 2), r(ay - h - 12)],
      [cx(ax - w / 2), r(ay - h - 8)],
      [cx(ax - w / 2), r(ay - h - 16)],
      [cx(ax - w * 0.2), r(ay - h - 12)],
      [cx(ax - w * 0.8), r(ay - h - 12)],
      [cx(ax - 4), r(ay - h - 25)],
      [cx(ax - w + 4), r(ay - h - 25)],
      [r(ax + 8), r(ay - h - 8)],
      [r(ax - w - 8), r(ay - h - 8)],
      [r(ax + 12), r(ay - h - 12)],
      [r(ax - w - 12), r(ay - h - 12)],
      [r(ax + 12), cy(ay - h / 2)],
      [r(ax - w - 12), cy(ay - h / 2)],
      [r(ax + 8), cy(ay - h / 2)],
      [r(ax - w - 8), cy(ay - h / 2)],
      [r(ax + 10), cy(ay - h * 0.8)],
      [r(ax - w - 10), cy(ay - h * 0.8)],
      [r(ax + 10), cy(ay - h * 0.2)],
      [r(ax - w - 10), cy(ay - h * 0.2)],
      [cx(ax - w / 2), r(ay + 12)],
      [cx(ax - w / 2), r(ay + 8)],
      [cx(ax - w / 2), r(ay + 16)],
      [cx(ax - w * 0.2), r(ay + 12)],
      [cx(ax - w * 0.8), r(ay + 12)],
      [r(ax + 8), r(ay + 8)],
      [r(ax - w - 8), r(ay + 8)],
    ]

    let chosen: MapRect | undefined
    for (const obsPad of [GAP, 0]) {
      for (const [x, y] of cands) {
        if (!inBounds(x, y)) continue
        const rect: MapRect = { x, y, w, h }
        if (
          placed.some((p) => overlaps(rect, p.rect, GAP)) ||
          obstacles.some((o) => overlaps(rect, o, obsPad))
        )
          continue
        chosen = rect
        break
      }
      if (chosen !== undefined) break
    }

    if (chosen !== undefined) placed.push({ id: pin.id, ax, ay, rect: chosen, ids: [pin.id] })
    else if (nearest !== undefined) nearest.ids.push(pin.id)
    else {
      let best: MapRect = { x: cx(ax - w / 2), y: cy(ay - h - 12), w, h },
        bestScore = Infinity
      for (const [x, y] of cands) {
        const fx = cx(x),
          fy = cy(y),
          rect: MapRect = { x: fx, y: fy, w, h }
        const score =
          (fx !== x || fy !== y ? 1e12 : 0) + obstacles.reduce((s, o) => s + overlapArea(rect, o), 0)
        if (score < bestScore) {
          bestScore = score
          best = rect
        }
      }
      placed.push({ id: pin.id, ax, ay, rect: best, ids: [pin.id] })
    }
  }
  return placed.map((p) => ({ id: p.id, x: p.rect.x, y: p.rect.y, ids: p.ids }))
}
