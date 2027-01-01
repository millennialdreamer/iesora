import test from 'node:test'
import assert from 'node:assert/strict'
import { editableFees, jstDate, makeSlot, unpackInventory } from '@iesora/shared'
import { access, base, db, get, post, call } from './helpers.js'
const future = (days: number) => jstDate(new Date(Date.now() + days * 86400000))
test('V3 · map inventory, personal quote versions, private appointments, supplements and concurrent review', async () => {
  const [student, other, third, agent, stranger] = (await Promise.all(
    ['a3', 'b3', 'c3', 'agent1', 'agent2'].map(access),
  )) as [string, string, string, string, string]
  const payload = await get('/discovery')
  const { homes } = unpackInventory(payload)
  const p = (await get('/properties')).items[0]
  assert.equal(homes.length, 20)
  assert.equal(homes.find((x) => x.id === p.id)?.initialTotal, p.initialTotal)
  assert.doesNotMatch(
    JSON.stringify(payload),
    /"(addressFull|licenseFileKey|nickname|email|phone|i18nJson|delistNote)"/,
  )
  const url = '/properties/' + p.id
  const { threadId, inquiry } = await post(url + '/inquiries', {}, student)
  const thread = '/threads/' + threadId
  await get(thread + '/activity', other, 403)
  const offerPath = '/me/properties/' + p.id + '/offer'
  const before = await get(offerPath, student)
  const quote = {
    items: editableFees(before.costs).map((c) => ({ ...c, amount: c.amount ?? 0 })),
    startDate: future(5),
    overseas: 'yes',
  }
  quote.items[0]!.amount! += 2000
  await post('/partner' + thread + '/quote', quote, other, 403)
  await post('/partner' + thread + '/quote', quote, stranger, 403)
  await post('/partner' + thread + '/quote', { ...quote, items: quote.items.slice(1) }, agent, 422)
  const sent = await post('/partner' + thread + '/quote', quote, agent)
  const offer = await get(offerPath, student)
  assert.equal(offer.quoteId, sent.id)
  assert.equal(offer.costs.total, before.costs.total + 2000)
  assert.equal((await get(offerPath, other)).costs.total, before.costs.total)
  assert.equal((await get(thread + '/messages', student)).items.at(-1).quote.startDate, quote.startDate)
  const booking = {
    candidateSlots: [makeSlot(future(1) + 'T11:00')],
    contact: { method: 'wechat', value: 'iesora_test' },
    mode: 'online',
  }
  const { viewing } = await post(url + '/viewings', booking, student)
  assert.equal(viewing.inquiryId, inquiry.id)
  const visit = '/viewings/' + viewing.id
  await post('/partner' + visit + '/confirm', { slotIndex: 0 }, agent)
  const changes = { slots: [makeSlot(future(3) + 'T14:00')] }
  await post('/me' + visit + '/reschedule', changes, other, 403)
  await post('/me' + visit + '/reschedule', changes, student)
  assert.equal((await get(thread + '/activity', student)).viewing.confirmedSlot, null)
  await post('/partner' + visit + '/confirm', { slotIndex: 0 }, agent)
  await post('/partner' + visit + '/propose', changes, agent)
  await post('/me' + visit + '/accept', { slotIndex: 0 }, student)
  const data = { desiredMoveInDate: future(7), occupants: 1, skipViewingReason: 'overseas' }
  const apply = url + '/applications'
  await post(apply, { ...data, feeVersion: before.version }, student, 409)
  const { application: a } = await post(apply, { ...data, feeVersion: offer.version }, student)
  const { application: b } = await post(apply, data, other)
  assert.equal(a.feeSnapshot.costs.total, offer.costs.total)
  assert.equal(a.status, 'pending')
  await post(apply, { ...data, feeVersion: offer.version }, student, 409)
  const first = '/partner/applications/' + a.id,
    second = '/partner/applications/' + b.id
  await post(first + '/review', {}, stranger, 403)
  await post(first + '/approve', {}, agent, 409)
  for (const path of [first, second]) await post(path + '/review', {}, agent)
  const reason = { reason: '确认入住人数' }
  await post(first + '/request-info', reason, agent)
  await post(first + '/approve', {}, agent, 409)
  await post('/me/applications/' + a.id + '/supplement', reason, other, 403)
  await post('/me/applications/' + a.id + '/supplement', { reason: '一人入住' }, student)
  const act = await get(thread + '/activity', agent)
  assert.equal(act.application.supplement, '一人入住')
  assert.equal(act.application.status, 'reviewing')
  const answers = await Promise.all(
    [first, second].map((path) =>
      fetch(base + path + '/approve', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + agent, 'Content-Type': 'application/json' },
        body: '{}',
      }),
    ),
  )
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409])
  const apps = await db.contractApplication.findMany({
    where: { propertyId: p.id },
    include: { contract: true },
  })
  assert.deepEqual(apps.map((x) => x.status).sort(), ['approved', 'rejected'])
  const winner = apps.find((x) => x.status === 'approved')!
  assert.equal(winner.contract?.monthlyRent, winner.id === a.id ? offer.rent : p.rent)
  assert.ok(apps.find((x) => x.status === 'rejected')?.decisionNote)
  assert.equal(await db.serviceFee.count({ where: { inquiryId: inquiry.id } }), 0)
  await post(apply, data, third, 409)
  await call('PUT', url + '/favorite', {}, student)
  await db.property.update({ where: { id: p.id }, data: { status: 'hidden' } })
  assert.ok(
    (await get('/me/archived-favorites', student)).items.some(
      (s: { propertyId: string }) => s.propertyId === p.id,
    ),
  )
  assert.ok(!(await get('/discovery')).items.some((h: { id: string }) => h.id === p.id))
  await call('DELETE', url + '/favorite', {}, student)
  assert.equal((await get('/me/archived-favorites', student)).items.length, 0)
})
