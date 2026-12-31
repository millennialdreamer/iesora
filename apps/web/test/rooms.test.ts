import { expect, test } from 'vitest'
import {
  addFurniture,
  areaPatch,
  areaPlaces,
  nextSearch,
  floorOf,
  layouts,
  pickAreas,
  roomSqm,
  settle,
  spanOf,
  trouble,
  type Placed,
} from '@iesora/shared'
import { schools } from '../src/experience/catalog'

test('Floor plans fill the stated area for every layout, without gaps or slivers', () => {
  for (const layout of layouts)
    for (const size of [14, 21.8, 25.2, 40, 66]) {
      // Nobody lists a three-bedroom home of 14 square metres.
      if (size < 14 * (Number(layout[0]) || 1)) continue
      const f = floorOf(layout, size)
      const sum = f.rooms.reduce((n, r) => n + r.w * r.h, 0)
      expect(Math.abs(sum - size)).toBeLessThan(0.2)
      for (const r of f.rooms) {
        expect(Math.min(r.w, r.h)).toBeGreaterThan(0.6)
        expect(r.x + r.w).toBeLessThanOrEqual(f.width + 0.001)
        expect(r.y + r.h).toBeLessThanOrEqual(f.depth + 0.001)
      }
      expect(f.rooms.filter((r) => ['main', 'bed'].includes(r.key)).length).toBe(Number(layout[0]) || 1)
      expect(roomSqm(f.rooms[0]!)).toBeGreaterThan(3)
    }
})
test('Furniture is placed where it fits, stays inside, and reports walls and overlaps', () => {
  const f = floorOf('1K', 25.2)
  const list: Placed[] = []
  for (const kind of ['single', 'desk', 'closet'] as const) list.push(addFurniture(f, list, kind))
  list.forEach((_, i) => expect(trouble(f, list, i)).toBeUndefined())
  const far = settle(f, { kind: 'single', x: 99, y: -4 })
  expect(far.x + spanOf(far)[0]).toBeLessThanOrEqual(f.width + 0.03)
  expect(far.y).toBe(0)
  expect(trouble(f, [list[0]!, { ...list[0]!, kind: 'desk' }], 1)).toBe('overlap')
  expect(trouble(f, [settle(f, { kind: 'double', x: 0, y: f.depth })], 0)).toBe('wall')
})
test('Area guide · three different municipalities, limits respected, and the wish changes the answer', () => {
  expect(areaPlaces().length).toBeGreaterThan(80)
  const waseda = schools.find((s) => s.nameJa === '早稲田大学')!
  const ask = (wish: 'cheap' | 'near' | 'lines' | 'quiet') =>
    pickAreas({ school: waseda, rentMax: 80000, tripMax: 40, wish })
  for (const wish of ['cheap', 'near', 'lines', 'quiet'] as const) {
    const areas = ask(wish)
    expect(new Set(areas.map((a) => a.ward)).size).toBe(3)
    for (const a of areas) expect([a.overBudget, a.overTime]).toEqual([false, false])
  }
  const mean = (list: { minutes: number }[]) => list.reduce((n, a) => n + a.minutes, 0) / 3
  expect(mean(ask('near'))).toBeLessThanOrEqual(mean(ask('cheap')))
  expect(ask('lines').every((a) => a.lines > 1)).toBe(true)
  // Nothing fits 30,000 yen: the closest ones come back marked instead of an empty page.
  expect(
    pickAreas({ school: waseda, rentMax: 25000, tripMax: 40, wish: 'cheap' }).every((a) => a.overBudget),
  ).toBe(true)
  // The area survives the change of school that comes with it.
  const answer = { school: waseda, rentMax: 80000, tripMax: 40, wish: 'cheap' as const }
  const q = nextSearch(
    new URLSearchParams('schoolId=x&box=1,2,3,4'),
    areaPatch(pickAreas(answer)[0]!, answer),
  )
  expect(q.get('schoolId')).toBe(waseda.id)
  expect(q.get('box')).toMatch(/^35\.\d+,139\.\d+,35\.\d+,139\.\d+$/)
})
