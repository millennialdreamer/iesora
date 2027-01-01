import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { access, call, db, get, patch, post } from './helpers.js'
import { alertFavorites, alertSearches, alertViewings } from '../src/plans.js'
import { day, hour } from '../src/core.js'
import { jstDate, makeSlot } from '@iesora/shared'

const token = await access('student'),
  agent = await access('agent1')
const put = (path: string, body: unknown, token: string, status?: number) =>
  call('PUT', path, body, token, status)
const drop = (path: string, token: string, status?: number) =>
  call('DELETE', path, undefined, token, status)
const notices = async (token: string, type: string) =>
  (await get('/notifications?limit=50', token)).items.filter((n: { type: string }) => n.type === type)

test('Saved searches · one digest per search at the chosen pace, only for homes not seen yet', async () => {
  const query = 'rentMax=90000&junk=1'
  const saved = await post('/me/searches', { name: '九万以内', query, frequency: 'daily' }, token)
  assert.ok(saved.total > 1)
  assert.equal(saved.fresh, 0)
  assert.equal((await post('/me/searches', { name: '改名', query }, token)).id, saved.id)
  assert.equal(await alertSearches(new Date(Date.now() + 2 * day)), 0)

  const row = await db.savedSearch.findUniqueOrThrow({ where: { id: saved.id } })
  await db.savedSearch.update({ where: { id: saved.id }, data: { seen: row.seen.slice(2) } })
  assert.equal(await alertSearches(), 0)
  assert.equal(await alertSearches(new Date(Date.now() + day)), 1)
  assert.equal(await alertSearches(new Date(Date.now() + 2 * day)), 0)
  const [notice] = await notices(token, 'search.new')
  assert.equal(notice.params.count, '2')
  assert.equal(notice.params.title, '改名')

  await patch('/me/searches/' + saved.id, { frequency: 'off' }, token)
  await db.savedSearch.update({ where: { id: saved.id }, data: { seen: [] } })
  assert.equal(await alertSearches(new Date(Date.now() + 9 * day)), 0)
  await drop('/me/searches/' + saved.id, agent, 403)
  await drop('/me/searches/' + saved.id, token)
  assert.deepEqual((await get('/me/searches', token)).items, [])
})

test('Saved homes · a lower price, leaving and coming back are each told once', async () => {
  const home = (await get('/properties?limit=50')).items.at(-1)
  await put('/properties/' + home.id + '/favorite', {}, token)
  await alertFavorites()
  const before = (await notices(token, 'favorite.price')).length
  await db.property.update({ where: { id: home.id }, data: { rent: home.rent - 3000 } })
  assert.equal(await alertFavorites(), 1)
  assert.equal(await alertFavorites(), 0)
  const list = await notices(token, 'favorite.price')
  assert.equal(list.length, before + 1)
  assert.equal(Number(list[0].params.from) - Number(list[0].params.to), 3000)
  await db.property.update({ where: { id: home.id }, data: { rent: home.rent, status: 'hidden' } })
  assert.equal(await alertFavorites(), 1)
  assert.equal((await notices(token, 'favorite.gone')).length, 1)
  await db.property.update({ where: { id: home.id }, data: { status: 'published' } })
  assert.equal(await alertFavorites(), 1)
  assert.equal((await notices(token, 'favorite.back')).length, 1)
  await drop('/properties/' + home.id + '/favorite', token)
})

test('Shared list · anyone with the link rates, nobody else can edit, stopping it kills the link', async () => {
  const homes = (await get('/properties?limit=3')).items.map((p: { id: string }) => p.id)
  const { id } = await post('/me/lists', { title: '和妈妈一起看', propertyIds: homes }, token)
  const mum = randomUUID()
  const note = { propertyId: homes[1], author: '妈妈', authorKey: mum, stars: 3 }
  await post('/shared/' + id + '/notes', note)
  const seen = await post('/shared/' + id + '/notes', { ...note, stars: 5, text: '离学校近' })
  assert.equal(seen.notes.length, 1)
  assert.equal(seen.notes[0].stars, 5)
  assert.ok(!JSON.stringify(seen).includes(mum) && !JSON.stringify(seen).includes('addressFull'))
  assert.equal((await notices(token, 'list.note')).length, 1)
  await post('/shared/' + id + '/notes', { ...note, propertyId: randomUUID() }, undefined, 404)
  await post('/shared/' + id + '/notes', { ...note, stars: 6 }, undefined, 422)

  await db.property.update({ where: { id: homes[0] }, data: { status: 'hidden' } })
  const later = await get('/shared/' + id)
  assert.equal(later.items[0].property, null)
  assert.ok(later.items[0].title)
  await put('/me/lists/' + id, { title: '剩两套', propertyIds: homes.slice(0, 2) }, token)
  await db.property.update({ where: { id: homes[0] }, data: { status: 'published' } })
  const mine = (await get('/me/lists', token)).items
  assert.deepEqual([mine[0].homes, mine[0].people], [2, 1])
  await put('/me/lists/' + id, { title: 'x', propertyIds: homes }, agent, 403)
  await drop('/me/lists/' + id, token)
  await get('/shared/' + id, undefined, 404)
})
test('Alert channel offers only what this server can deliver', async () => {
  const plain = await get('/me/alert-channel', token)
  assert.deepEqual([plain.channel, plain.available, plain.line.addUrl], ['app', ['app'], null])
  await post('/me/line', {}, token, 422)
  await put('/me/alert-channel', { channel: 'line' }, token, 422)
})
test('After a viewing, one reminder asks for notes', async () => {
  const p = (await get('/properties?limit=1')).items[0]
  // Adding an hour to the current time crosses midnight for runs after 23:00 in Tokyo.
  const slot = makeSlot(jstDate(new Date(Date.now() + 2 * day)) + 'T11:00', 60)
  const start = new Date(slot.startAt)
  const made = await post(
    '/properties/' + p.id + '/viewings',
    { mode: 'onsite', candidateSlots: [slot], contact: { method: 'email', value: 'a@example.test' } },
    token,
  )
  await db.viewing.update({
    where: { id: made.viewing.id },
    data: { status: 'confirmed', confirmedSlot: slot },
  })
  assert.equal(await alertViewings(), 0)
  assert.equal(await alertViewings(new Date(+start + 2 * hour)), 1)
  assert.equal(await alertViewings(new Date(+start + 3 * hour)), 0)
})
