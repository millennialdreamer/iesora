import { test } from 'node:test'
import assert from 'node:assert/strict'
import { get } from './helpers.js'
import { bandOf, placesNear } from '../src/around.js'
import { floodText, matchHomes, rentLevel, insidePoly, type Property } from '@iesora/shared'

test('Around · nearest first, on foot, at most a few of each kind', () => {
  const list = placesNear(35.70932, 139.71973)
  const shops = list.filter((x) => x.kind === 'convenience')
  assert.ok(shops.length > 0 && shops.length <= 6)
  assert.deepEqual(
    shops.map((x) => x.walkMin),
    shops.map((x) => x.walkMin).sort((a, b) => a - b),
  )
  assert.ok(list.every((x) => x.walkMin >= 1 && x.walkMin <= 20))
  assert.deepEqual(placesNear(0, 0), [])
})
test('Flood · official colours become depth bands, blank stays dry and unknown is never called safe', () => {
  assert.equal(bandOf(0, 0, 0, 0), 0)
  assert.equal(bandOf(247, 245, 169, 255), 1)
  assert.equal(bandOf(255, 216, 192, 255), 2)
  assert.equal(bandOf(255, 183, 183, 255), 3)
  assert.equal(bandOf(255, 145, 145, 255), 4)
  assert.equal(floodText(undefined, 'zh').level, 'unknown')
  assert.equal(floodText(2, 'zh').level, 'high')
})
test('Rent level needs five similar homes; a drawn area keeps only homes inside', async () => {
  const all: Property[] = (await get('/properties?mode=all&limit=50')).items
  const p = all[0]!
  const like = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...p, id: 'x' + i, monthly: p.monthly + 6000 }))
  assert.equal(rentLevel(p, like(4)), undefined)
  assert.equal(rentLevel(p, like(5))?.diff, -6000)
  const poly = [
    { lat: p.lat - 0.002, lng: p.lng - 0.002 },
    { lat: p.lat + 0.002, lng: p.lng - 0.002 },
    { lat: p.lat + 0.002, lng: p.lng + 0.002 },
    { lat: p.lat - 0.002, lng: p.lng + 0.002 },
  ]
  const inside = matchHomes(all, { poly })
  assert.ok(inside.some((x) => x.id === p.id) && inside.length < all.length)
  assert.ok(inside.every((x) => insidePoly(x, poly)))
})
