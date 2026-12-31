/** Shapes in metres, east and south of the home's own point. */
export type P = [x: number, y: number]
export const areaOf = (r: P[]) =>
  Math.abs(
    r.reduce((a, [x, y], i) => {
      const [u, v] = r[(i + 1) % r.length]!
      return a + x * v - u * y
    }, 0) / 2,
  )
export function inside(r: P[], [x, y]: P) {
  let odd = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i]!,
      [bx, by] = r[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd
  }
  return odd
}
const middle = (r: P[]): P => {
  const n = r.length
  return [r.reduce((a, p) => a + p[0], 0) / n, r.reduce((a, p) => a + p[1], 0) / n]
}
/** A point that is certainly inside, even when the building is L-shaped. */
export function heart(r: P[]): P {
  const c = middle(r)
  if (inside(r, c)) return c
  const ys = r.map((p) => p[1]),
    lo = Math.min(...ys),
    hi = Math.max(...ys)
  let best: P = r[0]!,
    wide = 0
  for (let i = 1; i < 10; i++) {
    const y = lo + ((hi - lo) * i) / 10,
      xs: number[] = []
    r.forEach(([ax, ay], n) => {
      const [bx, by] = r[(n + 1) % r.length]!
      if (ay > y !== by > y) xs.push(((bx - ax) * (y - ay)) / (by - ay) + ax)
    })
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2)
      if (xs[k + 1]! - xs[k]! > wide) {
        wide = xs[k + 1]! - xs[k]!
        best = [(xs[k]! + xs[k + 1]!) / 2, y]
      }
  }
  return best
}
/** The nearest building that could hold this many floors and a room of this size. */
export function choose(list: P[][], floors: number, sqm: number) {
  const least = Math.max(sqm * 1.15, floors >= 12 ? 260 : floors >= 7 ? 150 : floors >= 4 ? 80 : 40),
    most = floors <= 3 ? 420 : 3200
  let best: P[] | undefined,
    score = Infinity
  for (const r of list) {
    const a = areaOf(r)
    if (r.length < 3 || a < 25) continue
    const [x, y] = heart(r)
    const s = Math.hypot(x, y) + (a < least ? 60 * (1 - a / least) + 25 : 0) + (a > most ? 60 : 0)
    if (s < score) {
      score = s
      best = r
    }
  }
  return score < 170 ? best : undefined
}
/** A plain block when the map knows no building here. */
export function block(floors: number, sqm: number, seed: number): P[] {
  const a = Math.max(sqm * 2.2, floors > 8 ? 320 : floors > 3 ? 190 : 90),
    w = Math.sqrt(a * 1.5),
    d = a / w,
    turn = ((seed * 37) % 60) / 57.3
  return (
    [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ] as P[]
  ).map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)])
}
const cut = (r: P[], dir: P, most: number): P[] => {
  const out: P[] = []
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length]!,
      a = p[0] * dir[0] + p[1] * dir[1] - most,
      b = q[0] * dir[0] + q[1] * dir[1] - most
    if (a <= 0) out.push(p)
    if (a > 0 !== b > 0)
      out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)])
  })
  return out
}
/** The part of a floor that is this home: on the side it faces, as large as it is. */
export function unitOf(r: P[], face: number, sqm: number, seed: number): P[] {
  const all = areaOf(r)
  if (all < sqm * 1.4) return r
  // The walls run along the longest side.
  let long = 0,
    turn = 0
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length]!,
      d = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (d > long) {
      long = d
      turn = Math.atan2(q[1] - p[1], q[0] - p[0])
    }
  })
  const want: P = [Math.sin((face * Math.PI) / 180), -Math.cos((face * Math.PI) / 180)]
  let u: P = [1, 0],
    match = -2
  for (let k = 0; k < 4; k++) {
    const a = turn + (k * Math.PI) / 2,
      v: P = [Math.cos(a), Math.sin(a)],
      m = v[0] * want[0] + v[1] * want[1]
    if (m > match) {
      match = m
      u = v
    }
  }
  const v: P = [-u[1], u[0]],
    on = (d: P) => r.map((p) => p[0] * d[0] + p[1] * d[1])
  const us = on(u),
    vs = on(v),
    front = Math.max(...us),
    from = Math.min(...vs),
    room = Math.max(...vs) - from
  const w = Math.min(room, Math.max(3.4, Math.sqrt(sqm * 0.62))),
    depth = sqm / w
  let best = r,
    most = -1
  const steps = Math.max(1, Math.round(room / w))
  for (let i = 0; i < steps; i++) {
    const n = (i + (seed % steps)) % steps,
      a = from + ((room - w) * n) / Math.max(1, steps - 1)
    let piece = cut(cut(r, v, a + w), [-v[0], -v[1]], -a)
    if (piece.length < 3) continue
    // Walls are rarely flat, so depth is measured from this part's own front.
    const own = Math.max(...piece.map((p) => p[0] * u[0] + p[1] * u[1]))
    piece = cut(piece, [-u[0], -u[1]], -(own - depth))
    if (piece.length < 3) continue
    const good = areaOf(piece) / sqm - (front - own) / 30
    if (good > most + 0.12) {
      most = good
      best = piece
    }
  }
  return best
}
const apart = ([x, y]: P, [ax, ay]: P, [bx, by]: P) => {
  const dx = bx - ax,
    dy = by - ay,
    k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + dx * k - x, ay + dy * k - y)
}
/** Whether any of these lines passes this close to a point. */
export const near = (lines: P[][], p: P, metres: number) =>
  lines.some((l) => l.some((q, i) => i > 0 && apart(p, l[i - 1]!, q) < metres))
/** How far to move a plain block so it stands on no road, railway or other building. */
export function clearSpot(r: P[], buildings: P[][], lines: P[][]): P {
  const wide = Math.max(...r.map(([x, y]) => Math.hypot(x, y)))
  for (let d = 0; d <= 90; d += 6)
    for (let k = 0; k < (d ? 12 : 1); k++) {
      const at: P = [Math.sin((k * Math.PI) / 6) * d, Math.cos((k * Math.PI) / 6) * d]
      if (near(lines, at, wide + 3)) continue
      if (buildings.some((b) => inside(b, at) || near([[...b, b[0]!]], at, wide + 1))) continue
      return at
    }
  return [0, 0]
}
/** Posts at the corners and windows along the walls, for drawing the building. */
export function frame(r: P[]) {
  const posts: P[][] = [],
    panes: P[][] = []
  const s = 0.16
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length]!,
      long = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (long < 0.4) return
    const u: P = [(q[0] - p[0]) / long, (q[1] - p[1]) / long],
      v: P = [-u[1], u[0]]
    if (posts.length < 40)
      posts.push([
        [p[0] - s, p[1] - s],
        [p[0] + s, p[1] - s],
        [p[0] + s, p[1] + s],
        [p[0] - s, p[1] + s],
      ])
    const n = Math.min(14, Math.floor((long - 0.8) / 2.6)),
      step = long / Math.max(1, n)
    for (let k = 0; k < n && panes.length < 60; k++) {
      const a = step * k + step * 0.16,
        b = step * (k + 1) - step * 0.16
      panes.push(
        (
          [
            [a, -0.07],
            [b, -0.07],
            [b, 0.07],
            [a, 0.07],
          ] as P[]
        ).map(([m, w]) => [p[0] + u[0] * m + v[0] * w, p[1] + u[1] * m + v[1] * w]),
      )
    }
  })
  return { posts, panes }
}
/** The same shape, this many metres larger or smaller all round. */
export function sized(r: P[], by: number): P[] {
  const [x, y] = middle(r)
  return r.map(([a, b]) => {
    const d = Math.hypot(a - x, b - y) || 1
    return [a + ((a - x) / d) * by * 1.4, b + ((b - y) / d) * by * 1.4]
  })
}
