import test from 'node:test'
import assert from 'node:assert/strict'
import {
  walkRadiusMeters,
  commute,
  rankHomes,
  budgetGap,
  knownInitial,
  placePins,
  atlasEvent,
  atlasFrame,
  deliverAtlasEvent,
  makeFrame,
  type Property,
} from '@iesora/shared'
const rows = [270300, 257375, 292150].map((initialTotal, i) => ({
  id: String(i),
  monthly: 80000,
  lat: 35 + i,
  lng: 139,
  initialTotal,
  commute: { walkMin: 10 + 2 * i },
  unconfirmedCount: 0,
}))
test('Atlas · exact double-budget cutoffs, ties, missing fees and estimates', () => {
  const other = { ...rows[0]!, id: 'tie' }
  const unknown = { ...rows[1]!, id: 'u', unconfirmedCount: 1 }
  const noTime = { ...rows[1]!, id: 'x', walkMin: 3, commute: undefined }
  const input = [...rows, other, unknown, noTime]
  const result = rankHomes(input, { initialMax: 270000, campusMax: 14 })
  assert.deepEqual(
    result.visible.map((p) => p.id),
    ['1', '0', 'tie', '2', 'u'],
  )
  assert.equal(result.fit.length, 1)
  assert.equal(result.nextMax, 270300)
  assert.equal(result.nextCount, 2)
  assert.equal(budgetGap(result.fit[0]!, 270000), 12625)
  assert.equal(budgetGap(other, 270000), -300)
  assert.equal(knownInitial(unknown), undefined)
  assert.equal(knownInitial({ initialTotal: 0 }), 0)
  assert.equal(budgetGap({ initialTotal: NaN }, 270000), undefined)
  assert.equal(rankHomes(input, { initialMax: 270300, campusMax: 12 }).fit.length, 3)
  assert.deepEqual(
    rankHomes(input, { bounds: { west: 138, south: 35.9, north: 36, east: 139 } }).visible.map((p) => p.id),
    ['1', 'x', 'u'],
  )
  assert.deepEqual(
    input.map((p) => p.id),
    ['0', '1', '2', 'tie', 'u', 'x'],
  )
})
test('Atlas · layout separates three markers on a phone, clusters coincident prices, no lost IDs', () => {
  const pins = [
    { id: 'a', x: 132, y: 199, w: 78, h: 32 },
    { id: 'b', x: 85, y: 105, w: 105, h: 40 },
    { id: 'c', x: 319, y: 257, w: 90, h: 40 },
  ]
  const obstacles = [{ x: 210, y: 100, w: 94, h: 80 }]
  const placements = placePins(pins, 390, 350, obstacles)
  assert.equal(placements.length, 3)
  for (const p of placements) {
    const pin = pins.find((q) => q.id === p.id)!
    assert.ok(p.x >= 5 && p.x + pin.w <= 385 && p.y >= 5 && p.y + pin.h <= 345)
    for (const o of obstacles)
      assert.ok(p.x + pin.w <= o.x || o.x + o.w <= p.x || p.y + pin.h <= o.y || o.y + o.h <= p.y)
    obstacles.push({ ...p, w: pin.w, h: pin.h })
  }
  const dense = Array.from({ length: 24 }, (_, i) => ({ ...pins[i % 3]!, id: String(i) }))
  const result = placePins(dense, 390, 350)
  assert.equal(result.length, 3)
  assert.equal(new Set(result.flatMap((p) => p.ids)).size, 24)
  assert.deepEqual(placePins(dense, 390, 350), result)
})
test('Atlas · map bridge only exposes public fields and accepts well formed actions for current homes', () => {
  const p = {
    ...rows[1]!,
    title: 'Test',
    stations: [],
    addressFull: 'unit-19',
    phone: 'not-for-map',
    unconfirmedCount: 1,
  }
  const view = makeFrame(
    { properties: [p as unknown as Property], budget: {}, mode: 'initial', expanded: false },
    'zh',
  )
  assert.equal(atlasFrame.safeParse(view).success, true)
  assert.equal(view.homes[0]!.initial, undefined)
  assert.ok(!JSON.stringify(view).match(/unit-19|not-for-map/))
  const actions: string[] = []
  const callbacks = {
    onSelect: (id: string) => actions.push(id),
    onArea: () => {},
    onMode: () => {},
    onExpand: () => {},
  }
  deliverAtlasEvent({ action: 'select', id: 'missing' }, callbacks, view)
  deliverAtlasEvent({ action: 'select', id: '1' }, callbacks, view)
  assert.deepEqual(actions, ['1'])
  assert.ok(
    !atlasEvent.safeParse({ action: 'area', bounds: { north: 99, east: 190, west: 0, south: 10 } }).success,
  )
  assert.ok(!atlasEvent.safeParse({ action: 'submit' }).success)
})
test('Atlas · campus rings agree with walk estimates at the same cutoff', () => {
  for (const minutes of [10, 20]) {
    const radius = walkRadiusMeters(minutes)
    const campus = { lat: 35.709, lng: 139.717 }
    const north = (meters: number) => ({
      ...campus,
      lat: campus.lat + (meters * 180) / (Math.PI * 6371000),
    })
    assert.equal(commute(campus, north(radius)).walkMin, minutes)
    assert.equal(commute(campus, north(radius + 2)).walkMin, minutes + 1)
  }
})
