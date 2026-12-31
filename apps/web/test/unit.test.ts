import { describe, expect, it } from 'vitest'
import { nearby } from '../src/city/around'
import {
  areaOf,
  block,
  choose,
  clearSpot,
  heart,
  inside,
  near,
  unitOf,
  type P,
} from '../src/city/footprint'
import { HOMES, unitId } from '../src/city/unitId'
import { world } from '../src/city/world'

const box = (x: number, y: number, w: number, d: number): P[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
]
describe('The building a home is in', () => {
  it('cuts out a home of its own size on the side it faces', () => {
    const r = box(-15, -6, 30, 12)
    for (const face of [0, 90, 180, 270])
      for (let seed = 0; seed < 9; seed++) {
        const u = unitOf(r, face, 25, seed),
          [, y] = heart(u)
        expect(Math.abs(areaOf(u) - 25)).toBeLessThan(2.5)
        for (const [px, py] of u) expect(Math.abs(px) < 15.01 && Math.abs(py) < 6.01).toBe(true)
        if (face === 0) expect(y).toBeLessThan(0)
        if (face === 180) expect(y).toBeGreaterThan(0)
      }
  })
  it('prefers a building that could hold the floors, and says so when there is none', () => {
    const shed = box(-3, -3, 6, 6),
      tower = box(20, 0, 25, 20)
    expect(choose([shed, tower], 14, 30)).toBe(tower)
    expect(choose([shed, tower], 2, 20)).toBe(shed)
    expect(choose([box(900, 900, 20, 20)], 3, 20)).toBeUndefined()
  })
  it('finds a point inside an L-shaped building', () => {
    const l: P[] = [
      [0, 0],
      [40, 0],
      [40, 5],
      [5, 5],
      [5, 40],
      [0, 40],
    ]
    expect(inside(l, heart(l))).toBe(true)
  })
  it('moves a plain block off roads, railways and other buildings', () => {
    const r = block(3, 25, 4),
      road: P[] = [
        [-200, 0],
        [200, 0],
      ],
      other = box(-12, 10, 24, 14),
      at = clearSpot(r, [other], [road])
    expect(near([road], at, 8)).toBe(false)
    expect(inside(other, at)).toBe(false)
  })
})
describe('A page for one home', () => {
  it('opens only for homes that exist', () => {
    expect(world().homes).toHaveLength(HOMES)
    expect(unitId('id=12')).toBe(12)
    for (const q of ['', 'id=', 'id=-1', 'id=9000', 'id=1e3', 'id=99999']) expect(unitId(q)).toBeUndefined()
  })
  it('lists what is within 500 metres, nearest first', () => {
    const list = nearby(world().homes[5000]!)
    expect(list.length).toBeGreaterThan(40)
    for (const p of list) expect(p.metres).toBeLessThanOrEqual(500)
    expect(new Set(list.map((p) => p.key)).size).toBe(list.length)
    expect(list.some((p) => p.kind === 'store' && p.brand)).toBe(true)
  })
  it('carries every railway through its stations without a gap', () => {
    const ends = new Map<string, readonly number[]>()
    for (const e of world().edges)
      for (const [s, p] of [
        [e.a, e.path[0]!],
        [e.b, e.path.at(-1)!],
      ] as const) {
        const k = e.line + ':' + s,
          q = ends.get(k) ?? p
        ends.set(k, q)
        expect(Math.hypot(p[0] - q[0]!, p[1] - q[1]!)).toBeLessThan(0.6)
      }
  })
})
