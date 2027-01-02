import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { jstDate } from '@iesora/shared'
import { answer, createHistory } from '../apps/mobile/src/experience/history'
import { homes, samples, sampleCosts } from '../apps/web/src/experience/catalog'

function device() {
  let value: string | null = null
  const store = {
    get: () => value,
    put: (s: string) => {
      value = s
    },
  }
  return { open: () => createHistory(store, () => 'zh'), raw: store.get }
}

test('standalone app can read both catalogs and prices without network or an account', async () => {
  const d = device(),
    app = d.open()
  const prev = globalThis.fetch
  globalThis.fetch = async () => {
    throw Error('Network forbidden in this test')
  }
  try {
    const inventory = await app.api.discover()
    assert.equal(inventory.homes.length, 1000)
    assert.equal(inventory.schools.length, 49)
    for (const p of [homes[0]!, samples().homes.at(-1)!]) {
      const detail = await app.api.detail(p.id)
      assert.equal(detail.property.id, p.id)
      const cost = await app.api.costs(p.id)
      assert.equal(cost.total, sampleCosts(p.id).total)
      assert.ok((await app.api.translate(p.id, 'en')).text.length)
      assert.match(answer(p, 'station', 'en'), /station/)
      assert.match(answer(p, '内見', 'ja'), /デモ/)
    }
    assert.equal(d.raw(), null)
    assert.equal(app.read().requests.length, 0)
  } finally {
    globalThis.fetch = prev
  }
})

test('favorite, conversation and application survive restart, one active request per home', () => {
  const d = device(),
    app = d.open(),
    p = samples().homes.at(-1)!
  let changes = 0
  const stop = app.subscribe(() => changes++)
  app.toggle(p.id)
  app.openChat(p.id)
  app.openChat(p.id)
  app.openChat(p.id, '离车站多远')
  assert.equal(app.read().chats.length, 1)
  assert.equal(app.read().chats[0]!.notes.length, 3)
  assert.throws(() => app.apply(p.id, '2000-01-01', 1))
  assert.throws(() => app.apply(p.id, jstDate(), 0))
  assert.equal(app.apply(p.id, jstDate(), 2), true)
  assert.equal(app.apply(p.id, jstDate(), 3), false)
  assert.equal(changes, 4)
  stop()
  const next = d.open()
  assert.deepEqual(next.read(), app.read())
  const request = next.read().requests[0]!
  assert.equal(request.people, 2)
  assert.equal(request.monthly, p.monthly)
  assert.equal(request.initial, sampleCosts(p.id).total)
  next.withdraw(request.id)
  next.toggle(p.id)
  assert.equal(d.open().read().requests.length, 0)
  assert.equal(d.open().read().saved.length, 0)
  next.clear()
  assert.equal(d.open().read().chats.length, 0)
})

test('validated tour slots persist but contact values do not', () => {
  const d = device(),
    app = d.open(),
    p = homes[1]!
  const day = jstDate(new Date(Date.now() + 86400000))
  const slot = {
    startAt: new Date(day + 'T05:00:00Z').toISOString(),
    endAt: new Date(day + 'T05:45:00Z').toISOString(),
  }
  const address = 'example-tour@example.test'
  assert.throws(() => app.reserve(p.id, [slot], 'email', 'invalid', 'online'))
  assert.throws(() => app.reserve(p.id, [slot, slot], 'email', address, 'onsite'))
  assert.throws(() => app.reserve('bad-id', [slot], 'email', address, 'online'))
  app.reserve(p.id, [slot], 'email', address, 'online')
  assert.ok(!d.raw()?.includes(address))
  const reloaded = d.open(),
    booking = reloaded.read().tours[0]!
  assert.deepEqual(booking.times, [slot])
  assert.equal(booking.channel, 'email')
  reloaded.cancelTour(booking.id)
  assert.deepEqual(d.open().read().tours, [])
})

test('unavailable device storage reports a temporary session and keeps the screen usable', () => {
  const app = createHistory(
    {
      get: () => '{',
      put: () => {
        throw Error('Storage unavailable')
      },
    },
    () => 'en',
  )
  assert.equal(app.temporary(), true)
  app.toggle(homes[0]!.id)
  assert.equal(app.read().saved.length, 1)
  assert.equal(app.temporary(), true)
})
