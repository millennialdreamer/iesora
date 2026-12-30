import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import {
  enums,
  validBirthDate,
  calculateItems,
  sumCosts,
  safeReturnTo,
  validSlots,
  commute,
  settingsInput,
  uuid,
} from '@iesora/shared'
import { db, seed } from './db.js'
test('v1 schema, defaults, shared enums, fixtures and uuid primary keys', async () => {
  seed()
  assert.deepEqual(
    await Promise.all([db.property.count(), db.agent.count(), db.inquiry.count(), db.serviceFee.count()]),
    [20, 3, 12, 3],
  )
  for (const model of Prisma.dmmf.datamodel.models) {
    assert.ok(['id', 'createdAt', 'updatedAt'].every((k) => model.fields.some((f) => f.name === k)))
    assert.equal(model.fields.find((f) => f.name === 'id')?.nativeType?.[0], 'Uuid')
    assert.ok(!/[A-Z]/.test(model.dbName!))
  }
  for (const e of Prisma.dmmf.datamodel.enums)
    assert.deepEqual(
      enums[e.name as keyof typeof enums],
      e.values.map((v) => v.name),
    )
  const config = settingsInput.parse(
    Object.fromEntries(
      (await db.setting.findMany()).filter((x) => x.key !== 'fixtureV1').map((x) => [x.key, x.value]),
    ),
  )
  assert.equal(config.billing.enabled, false)
  assert.equal(config.followupDays, 7)
  assert.ok(!Object.values(config.features).some(Boolean))
  const home = await db.property.findFirstOrThrow({ where: { art: 0 } })
  uuid.parse(home.id)
  assert.equal(sumCosts(await db.costItem.findMany({ where: { ownerId: home.id } })).total, 270300)
})
test('partial unique index permits a new application only after the first is no longer active', async () => {
  const { id: inquiryId, agentId, studentId, propertyId } = await db.inquiry.findFirstOrThrow()
  const data = { inquiryId, agentId, studentId, propertyId, desiredMoveInDate: new Date(), occupants: 1 }
  const x = await db.contractApplication.create({ data })
  await assert.rejects(db.contractApplication.create({ data }), { code: 'P2002' })
  await db.contractApplication.update({ where: { id: x.id }, data: { status: 'withdrawn' } })
  await db.contractApplication.create({ data })
})
test('calendar, Japan time, money, estimated walk and internal return paths', () => {
  const now = new Date('2026-12-31T15:01:00Z')
  assert.deepEqual(
    ['2014-01-01', '2014-01-02', '1906-01-02', '1906-01-01', '2027-02-29'].map((s) =>
      validBirthDate(s, now),
    ),
    [true, false, true, false, false],
  )
  assert.equal(validSlots([{ startAt: '2027-01-01T15:00:00Z', endAt: '2027-01-01T16:00:00Z' }], now), true)
  const res = sumCosts(calculateItems(50001, [{ code: 'deposit', months: 0.5 }, { code: 'keyMoney' }]))
  assert.equal(res.total, 25001)
  assert.equal(res.unconfirmed[0]?.amount, null)
  assert.equal(commute({ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 }).walkMin, 2)
  assert.equal(safeReturnTo('/rent?q=a'), '/rent?q=a')
  for (const dest of ['//bad', 'https://bad', '/\\bad', '/%2fexample.org', '/x/..//bad'])
    assert.equal(safeReturnTo(dest), '/')
})
